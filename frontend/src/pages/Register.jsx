import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import Autocomplete from '../components/ui/Autocomplete';
import { api } from '../api/client';
import { COLLEGES, DEPARTMENTS, PASS_OPTIONS, PASS_PRICING, YEARS } from '../lib/pricing';
import { compressImage } from '../lib/compressImage';

const STORAGE_KEY = 'registration_form_data';
const MAX_FILE_BYTES = 4 * 1024 * 1024;

export default function Register() {
    const navigate = useNavigate();
    const activeYear = Number(import.meta.env.VITE_ACTIVE_YEAR || 2026);
    const currentYearShort = String(activeYear % 100).padStart(2, '0');

    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [proofFile, setProofFile] = useState(null);
    const [proofPreviewUrl, setProofPreviewUrl] = useState(null);
    const [proofError, setProofError] = useState('');
    const [formError, setFormError] = useState('');
    const [errors, setErrors] = useState({});
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [form, setForm] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        collegeName: '',
        collegeLoc: '',
        department: '',
        yearOfStudy: 'I',
        gender: '',
        password: '',
        confirmPassword: '',
        registrationType: 'GENERAL',
        transactionId: '',
        acceptedTerms: false,
    });

    // Restore non-sensitive draft fields from localStorage
    useEffect(() => {
        try {
            const saved = sessionStorage.getItem(STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                setForm((prev) => ({
                    ...prev,
                    firstName: parsed.firstName || '',
                    lastName: parsed.lastName || '',
                    email: parsed.email || '',
                    phone: parsed.phone || '',
                    collegeName: parsed.collegeName || '',
                    collegeLoc: parsed.collegeLoc || '',
                    department: parsed.department || '',
                    yearOfStudy: parsed.yearOfStudy || 'I',
                    gender: parsed.gender || '',
                    registrationType: PASS_PRICING[parsed.registrationType] ? parsed.registrationType : 'GENERAL',
                }));
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    // Persist non-sensitive fields in sessionStorage (cleared when tab closes)
    useEffect(() => {
        try {
            const { password, confirmPassword, transactionId, acceptedTerms, ...safe } = form;
            void password;
            void confirmPassword;
            void transactionId;
            void acceptedTerms;
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
        } catch {
            // ignore storage errors
        }
    }, [form]);

    useEffect(() => {
        return () => {
            if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
        };
    }, [proofPreviewUrl]);

    const updateField = (name, value) => {
        setForm((prev) => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors((prev) => ({ ...prev, [name]: '' }));
        }
    };

    const handleProofUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setProofError('');
        if (!file.type.startsWith('image/')) {
            setProofError('Please select a valid image file (PNG, JPEG, WebP, GIF).');
            return;
        }
        if (file.size > MAX_FILE_BYTES) {
            setProofError('Image must be 4MB or smaller.');
            return;
        }
        if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
        setProofFile(file);
        setProofPreviewUrl(URL.createObjectURL(file));
    };

    const validateStep1 = () => {
        const next = {};
        if (!form.firstName.trim()) next.firstName = 'First name is required.';
        if (!form.lastName.trim()) next.lastName = 'Last name is required.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Valid email is required.';
        const digits = form.phone.replace(/\D/g, '');
        if (digits.length < 10) next.phone = 'Valid 10-digit mobile number is required.';
        if (!form.gender) next.gender = 'Please select your gender.';
        if (!form.collegeName.trim()) next.collegeName = 'College name is required.';
        if (!form.collegeLoc.trim()) next.collegeLoc = 'College location is required.';
        if (!form.department.trim()) next.department = 'Department is required.';
        if (!form.yearOfStudy) next.yearOfStudy = 'Year of study is required.';
        if (form.password.length < 8) next.password = 'Password must be at least 8 characters.';
        if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleNext = () => {
        setFormError('');
        if (validateStep1()) setStep(2);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');
        setProofError('');

        const next = {};
        if (!proofFile) setProofError('Payment proof image is required.');
        if (!form.transactionId.trim()) next.transactionId = 'Transaction ID / UTR is required.';
        if (!form.acceptedTerms) next.acceptedTerms = 'You must accept the Terms & Conditions.';
        setErrors(next);
        if (!proofFile || Object.keys(next).length > 0) return;

        const selectedPass = PASS_PRICING[form.registrationType] || PASS_PRICING.GENERAL;
        setLoading(true);
        let tempSessionSet = false;
        try {
            // 1. Register user account
            await api.register({
                first_name: form.firstName.trim(),
                last_name: form.lastName.trim(),
                email: form.email.trim().toLowerCase(),
                phone: form.phone.trim(),
                college_name: form.collegeName.trim(),
                college_loc: form.collegeLoc.trim(),
                department: form.department.trim(),
                year_of_study: form.yearOfStudy,
                gender: form.gender,
                password: form.password,
                registration_type: selectedPass.id,
            });

            // 2. Authenticate temporarily (HttpOnly cookie) to upload payment proof & submit payment record
            await api.login({
                email: form.email.trim().toLowerCase(),
                password: form.password,
            });
            tempSessionSet = true;

            // 3. Compress & upload payment proof
            const optimizedFile = await compressImage(proofFile);
            const uploaded = await api.uploadPaymentProof(optimizedFile, form.transactionId.trim());

            // 4. Create payment record
            await api.submitPayment({
                amount: selectedPass.amount,
                payment_channel: 'ONLINE',
                package_type: selectedPass.packageType,
                transaction_id: form.transactionId.trim(),
                proof_url: uploaded.proof_url,
                proof_path: uploaded.proof_path,
                capture_source: 'WEBSITE',
                year: activeYear,
            });

            sessionStorage.removeItem(STORAGE_KEY);
            navigate('/login?registered=1');
        } catch (err) {
            setFormError(err.message || 'Registration failed. Please try again.');
        } finally {
            if (tempSessionSet) {
                await api.logout().catch(() => {});
            }
            setLoading(false);
        }
    };

    const selectedPass = PASS_OPTIONS.find((p) => p.id === form.registrationType) || PASS_OPTIONS[0];

    return (
        <div className="min-h-[80vh] py-6 sm:py-10 bg-gray-50 flex items-center justify-center">
            <div className="w-full max-w-2xl">
                <div className="text-center mb-8">
                    <h1 className="text-3xl font-bold text-gray-900">
                        Shackles &apos;{currentYearShort} Registration
                    </h1>
                    <p className="text-gray-500 mt-2">Complete your profile to join the symposium.</p>
                </div>

                <div className="card max-w-2xl mx-auto p-4 sm:p-6 md:p-8 bg-white shadow-xl rounded-2xl">
                    {/* Progress Bar */}
                    <div className="flex mb-8 text-sm font-medium text-gray-400">
                        <span className={step === 1 ? 'text-black font-bold' : ''}>
                            1. Personal Details
                        </span>
                        <span className="mx-2">→</span>
                        <span className={step === 2 ? 'text-black font-bold' : ''}>
                            2. Payment &amp; Verify
                        </span>
                    </div>

                    {formError && (
                        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                            {formError}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        {/* SECTION 1: DETAILS */}
                        {step === 1 && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <input
                                            value={form.firstName}
                                            onChange={(e) => updateField('firstName', e.target.value)}
                                            placeholder="First Name"
                                            className="input-field"
                                        />
                                        {errors.firstName && (
                                            <p className="mt-1 text-xs text-red-500">{errors.firstName}</p>
                                        )}
                                    </div>
                                    <div>
                                        <input
                                            value={form.lastName}
                                            onChange={(e) => updateField('lastName', e.target.value)}
                                            placeholder="Last Name"
                                            className="input-field"
                                        />
                                        {errors.lastName && (
                                            <p className="mt-1 text-xs text-red-500">{errors.lastName}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <input
                                            value={form.email}
                                            onChange={(e) => updateField('email', e.target.value)}
                                            type="email"
                                            placeholder="Email ID"
                                            className="input-field"
                                        />
                                        {errors.email && (
                                            <p className="mt-1 text-xs text-red-500">{errors.email}</p>
                                        )}
                                    </div>
                                    <div>
                                        <input
                                            value={form.phone}
                                            onChange={(e) => updateField('phone', e.target.value)}
                                            type="tel"
                                            inputMode="numeric"
                                            placeholder="Mobile (+91XXXXXXXXXX)"
                                            className="input-field"
                                        />
                                        {errors.phone && (
                                            <p className="mt-1 text-xs text-red-500">{errors.phone}</p>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <select
                                        value={form.gender}
                                        onChange={(e) => updateField('gender', e.target.value)}
                                        className="input-field text-gray-700 bg-white"
                                    >
                                        <option value="" disabled>
                                            Select Gender
                                        </option>
                                        <option value="MALE">Male</option>
                                        <option value="FEMALE">Female</option>
                                        <option value="OTHER">Other</option>
                                    </select>
                                    {errors.gender && (
                                        <p className="mt-1 text-xs text-red-500">{errors.gender}</p>
                                    )}
                                </div>

                                <div>
                                    <Autocomplete
                                        name="collegeName"
                                        value={form.collegeName}
                                        onChange={updateField}
                                        suggestions={COLLEGES}
                                        placeholder="Select or Type College Name"
                                    />
                                    {errors.collegeName && (
                                        <p className="mt-1 text-xs text-red-500">{errors.collegeName}</p>
                                    )}
                                </div>

                                <div>
                                    <input
                                        value={form.collegeLoc}
                                        onChange={(e) => updateField('collegeLoc', e.target.value)}
                                        placeholder="College Location"
                                        className="input-field"
                                    />
                                    {errors.collegeLoc && (
                                        <p className="mt-1 text-xs text-red-500">{errors.collegeLoc}</p>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <Autocomplete
                                            name="department"
                                            value={form.department}
                                            onChange={updateField}
                                            suggestions={DEPARTMENTS}
                                            placeholder="Department"
                                        />
                                        {errors.department && (
                                            <p className="mt-1 text-xs text-red-500">{errors.department}</p>
                                        )}
                                    </div>
                                    <div>
                                        <select
                                            value={form.yearOfStudy}
                                            onChange={(e) => updateField('yearOfStudy', e.target.value)}
                                            className="input-field bg-white"
                                        >
                                            {YEARS.map((y) => (
                                                <option key={y} value={y}>
                                                    Year {y}
                                                </option>
                                            ))}
                                        </select>
                                        {errors.yearOfStudy && (
                                            <p className="mt-1 text-xs text-red-500">{errors.yearOfStudy}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="relative">
                                        <input
                                            value={form.password}
                                            onChange={(e) => updateField('password', e.target.value)}
                                            type={showPassword ? 'text' : 'password'}
                                            placeholder="Password"
                                            className="input-field pr-10"
                                        />
                                        <button
                                            type="button"
                                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            onClick={() => setShowPassword((v) => !v)}
                                            className="absolute inset-y-0 right-3 flex items-center text-gray-500 hover:text-gray-700 cursor-pointer"
                                        >
                                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                        </button>
                                        {errors.password && (
                                            <p className="mt-1 text-xs text-red-500">{errors.password}</p>
                                        )}
                                    </div>
                                    <div className="relative">
                                        <input
                                            value={form.confirmPassword}
                                            onChange={(e) => updateField('confirmPassword', e.target.value)}
                                            type={showConfirmPassword ? 'text' : 'password'}
                                            placeholder="Re-Enter Password"
                                            className="input-field pr-10"
                                        />
                                        <button
                                            type="button"
                                            aria-label={
                                                showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                                            }
                                            onClick={() => setShowConfirmPassword((v) => !v)}
                                            className="absolute inset-y-0 right-3 flex items-center text-gray-500 hover:text-gray-700 cursor-pointer"
                                        >
                                            {showConfirmPassword ? (
                                                <EyeOff className="w-4 h-4" />
                                            ) : (
                                                <Eye className="w-4 h-4" />
                                            )}
                                        </button>
                                        {errors.confirmPassword && (
                                            <p className="mt-1 text-xs text-red-500">{errors.confirmPassword}</p>
                                        )}
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleNext}
                                    className="w-full bg-black text-white py-3 rounded-lg font-bold hover:bg-gray-800 transition cursor-pointer"
                                >
                                    Proceed to Payment →
                                </button>
                            </div>
                        )}

                        {/* SECTION 2: PAYMENT */}
                        {step === 2 && (
                            <div className="space-y-6">
                                {/* Registration Type Cards */}
                                <div>
                                    <label className="block text-sm font-bold mb-4 text-gray-800">
                                        Select Pass Type
                                    </label>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        {PASS_OPTIONS.map((type) => {
                                            const active = form.registrationType === type.id;
                                            return (
                                                <div
                                                    key={type.id}
                                                    onClick={() => updateField('registrationType', type.id)}
                                                    className={`cursor-pointer p-4 rounded-xl border-2 transition-all duration-200 flex flex-col justify-between ${
                                                        active
                                                            ? 'border-black bg-black text-white shadow-lg scale-105'
                                                            : 'border-gray-200 bg-white text-gray-600 hover:border-gray-400 hover:bg-gray-50'
                                                    }`}
                                                >
                                                    <div>
                                                        <p className="text-xs font-mono opacity-70 mb-1">
                                                            {`SH${currentYearShort}${type.codeSuffix}`}
                                                        </p>
                                                        <h3 className="font-bold text-lg leading-tight">
                                                            {type.label}
                                                        </h3>
                                                    </div>
                                                    <div className="mt-4 text-right">
                                                        <p
                                                            className={`text-xl font-black ${
                                                                active ? 'text-green-400' : 'text-black'
                                                            }`}
                                                        >
                                                            ₹{type.amount}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Payment QR Preview */}
                                <div className="bg-gray-50 p-6 rounded-xl border border-gray-200 text-center">
                                    <p className="text-sm text-gray-500 mb-2">Scan QR to Pay</p>
                                    <div className="w-56 h-56 bg-white border-2 border-gray-200 mx-auto mb-3 p-2 flex items-center justify-center rounded-lg">
                                        <img
                                            src={selectedPass.qrImage}
                                            alt={`Payment QR code for ${selectedPass.label} pass (₹${selectedPass.amount})`}
                                            className="w-full h-full object-contain"
                                        />
                                    </div>
                                    <p className="text-3xl font-black text-green-600">
                                        ₹ {selectedPass.amount}
                                    </p>
                                    <p className="text-xs text-gray-400 mt-1">
                                        Wait for payment to complete before uploading
                                    </p>
                                </div>

                                {/* Upload Proof */}
                                <div className="space-y-3">
                                    <label className="block text-sm font-medium mb-1">
                                        Upload Proof (Screenshot)
                                    </label>
                                    {proofFile && proofPreviewUrl ? (
                                        <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-center">
                                            <p className="text-green-700 font-bold text-sm">
                                                Screenshot Selected: {proofFile.name}
                                            </p>
                                            <a
                                                href={proofPreviewUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-xs text-blue-600 underline mt-1 block"
                                            >
                                                Preview Screenshot
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    URL.revokeObjectURL(proofPreviewUrl);
                                                    setProofPreviewUrl(null);
                                                    setProofFile(null);
                                                }}
                                                className="text-xs text-red-500 mt-2 hover:underline cursor-pointer"
                                            >
                                                Remove &amp; Select Again
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 bg-gray-50 flex justify-center hover:bg-gray-100 transition">
                                            <div className="w-full max-w-sm">
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleProofUpload}
                                                    className="block w-full text-sm text-gray-700 file:mr-3 file:rounded-md file:border-0 file:bg-black file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-gray-800"
                                                />
                                                <p className="mt-2 text-xs text-gray-500">
                                                    Accepted: PNG, JPEG, WebP, or GIF up to 4MB
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                    {proofError && <p className="mt-1 text-xs text-red-500">{proofError}</p>}

                                    <div>
                                        <input
                                            value={form.transactionId}
                                            onChange={(e) => updateField('transactionId', e.target.value)}
                                            placeholder="Enter Transaction ID / UTR"
                                            className="input-field mt-4"
                                        />
                                        {errors.transactionId && (
                                            <p className="mt-1 text-xs text-red-500">{errors.transactionId}</p>
                                        )}
                                    </div>
                                </div>

                                {/* Terms */}
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 bg-gray-50 p-3 rounded-sm">
                                        <input
                                            type="checkbox"
                                            id="terms"
                                            checked={form.acceptedTerms}
                                            onChange={(e) => updateField('acceptedTerms', e.target.checked)}
                                            className="w-4 h-4 accent-black"
                                        />
                                        <label htmlFor="terms" className="text-sm text-gray-600">
                                            I accept the{' '}
                                            <a
                                                href="/terms-and-conditions"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="underline text-black font-semibold hover:text-gray-800"
                                            >
                                                Terms &amp; Conditions
                                            </a>
                                        </label>
                                    </div>
                                    {errors.acceptedTerms && (
                                        <p className="mt-1 text-xs text-red-500">{errors.acceptedTerms}</p>
                                    )}
                                </div>

                                <div className="flex gap-4">
                                    <button
                                        type="button"
                                        onClick={() => setStep(1)}
                                        className="w-1/3 py-3 rounded-lg border border-gray-300 font-medium hover:bg-gray-50 transition cursor-pointer"
                                    >
                                        Back
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={loading}
                                        className={`w-2/3 bg-black text-white py-3 rounded-lg font-bold transition shadow-lg cursor-pointer ${
                                            loading ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-800'
                                        }`}
                                    >
                                        {loading ? 'Registering...' : 'Complete Registration'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </form>
                </div>
            </div>
        </div>
    );
}
