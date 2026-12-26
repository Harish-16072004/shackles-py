import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import Autocomplete from '../components/ui/Autocomplete';
import { api } from '../api/client';
import { COLLEGES, DEPARTMENTS, PASS_OPTIONS, PASS_PRICING, YEARS } from '../lib/pricing';
import { compressImage } from '../lib/compressImage';

const MAX_FILE_BYTES = 4 * 1024 * 1024;

export default function OnSpotRegistration() {
    const activeYear = Number(import.meta.env.VITE_ACTIVE_YEAR || 2026);
    const activeYearShort = String(activeYear % 100).padStart(2, '0');

    const [loading, setLoading] = useState(false);
    const [proofFile, setProofFile] = useState(null);
    const [proofPreviewUrl, setProofPreviewUrl] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState('');
    const [errors, setErrors] = useState({});
    const [successMessage, setSuccessMessage] = useState('');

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
        paymentChannel: 'CASH',
        transactionId: '',
        referralSource: '',
        acceptedTerms: false,
    });

    useEffect(() => {
        return () => {
            if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
        };
    }, [proofPreviewUrl]);

    const updateField = (name, value) => {
        setForm((prev) => ({ ...prev, [name]: value }));
        if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    };

    const handleProofUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setError('');
        if (!file.type.startsWith('image/')) {
            setError('Please select a valid image file.');
            return;
        }
        if (file.size > MAX_FILE_BYTES) {
            setError('Image must be 4MB or smaller.');
            return;
        }
        if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
        setProofFile(file);
        setProofPreviewUrl(URL.createObjectURL(file));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const next = {};
        if (!form.firstName.trim()) next.firstName = 'First name is required.';
        if (!form.lastName.trim()) next.lastName = 'Last name is required.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Valid email is required.';
        if (form.phone.replace(/\D/g, '').length < 10) next.phone = 'Valid mobile number is required.';
        if (!form.collegeName.trim()) next.collegeName = 'College name is required.';
        if (!form.collegeLoc.trim()) next.collegeLoc = 'College location is required.';
        if (!form.department.trim()) next.department = 'Department is required.';
        if (!form.gender) next.gender = 'Please select your gender.';
        if (form.password.length < 8) next.password = 'Password must be at least 8 characters.';
        if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
        if (!form.acceptedTerms) next.acceptedTerms = 'Please accept the terms and conditions.';
        setErrors(next);
        if (Object.keys(next).length > 0) return;

        if (form.paymentChannel === 'ONLINE' && !form.transactionId.trim() && !proofFile) {
            setError('For online payment, add a transaction ID or select a payment proof image.');
            return;
        }

        const selectedPass = PASS_PRICING[form.registrationType] || PASS_PRICING.GENERAL;
        setLoading(true);
        let tempSessionSet = false;
        try {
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

            await api.login({
                email: form.email.trim().toLowerCase(),
                password: form.password,
            });
            tempSessionSet = true;

            const txnId = form.transactionId.trim() || `CASH-${Date.now()}`;
            let proofUrl = '';
            let proofPath = null;
            if (proofFile) {
                const optimizedFile = await compressImage(proofFile);
                const uploaded = await api.uploadPaymentProof(optimizedFile, txnId);
                proofUrl = uploaded.proof_url;
                proofPath = uploaded.proof_path;
            }

            await api.submitPayment({
                amount: selectedPass.amount,
                payment_channel: form.paymentChannel,
                package_type: selectedPass.packageType,
                transaction_id: txnId,
                proof_url: proofUrl,
                proof_path: proofPath,
                capture_source: 'ON_SPOT',
                year: activeYear,
            });

            if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
            setProofFile(null);
            setProofPreviewUrl(null);
            setSuccessMessage(
                'Registration submitted. Your account will be activated after admin payment verification.'
            );
        } catch (err) {
            setError(err.message || 'Failed to submit on-spot registration.');
        } finally {
            if (tempSessionSet) {
                await api.logout().catch(() => {});
            }
            setLoading(false);
        }
    };

    const selectedPass = PASS_OPTIONS.find((p) => p.id === form.registrationType) || PASS_OPTIONS[0];

    return (
        <div className="min-h-[80vh] bg-gray-50 py-6 sm:py-10">
            <div className="mx-auto w-full max-w-3xl px-2 sm:px-4">
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold text-gray-900">
                        Shackles &apos;{activeYearShort} On-Spot Registration
                    </h1>
                    <p className="mt-2 text-gray-600">
                        Submit your details and payment info. Your account is activated after admin
                        verification.
                    </p>
                </div>

                {successMessage ? (
                    <div className="rounded-2xl border border-green-200 bg-green-50 p-8 text-center shadow-xs">
                        <h2 className="text-2xl font-bold text-green-800">Submission Received</h2>
                        <p className="mt-3 text-sm text-green-700">{successMessage}</p>
                        <p className="mt-2 text-xs text-green-700">
                            You can log in after an admin verifies your payment.
                        </p>
                        <Link
                            to="/login"
                            className="mt-5 inline-block rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
                        >
                            Go to Login
                        </Link>
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        className="rounded-2xl border bg-white p-4 sm:p-6 shadow-lg space-y-5"
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <input
                                    value={form.firstName}
                                    onChange={(e) => updateField('firstName', e.target.value)}
                                    placeholder="First name"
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
                                    placeholder="Last name"
                                    className="input-field"
                                />
                                {errors.lastName && (
                                    <p className="mt-1 text-xs text-red-500">{errors.lastName}</p>
                                )}
                            </div>
                            <div>
                                <input
                                    value={form.email}
                                    onChange={(e) => updateField('email', e.target.value)}
                                    type="email"
                                    placeholder="Email"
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
                                    placeholder="Mobile (+91XXXXXXXXXX)"
                                    className="input-field"
                                />
                                {errors.phone && (
                                    <p className="mt-1 text-xs text-red-500">{errors.phone}</p>
                                )}
                            </div>
                            <div>
                                <Autocomplete
                                    name="collegeName"
                                    value={form.collegeName}
                                    onChange={updateField}
                                    suggestions={COLLEGES}
                                    placeholder="College Name"
                                />
                                {errors.collegeName && (
                                    <p className="mt-1 text-xs text-red-500">{errors.collegeName}</p>
                                )}
                            </div>
                            <div>
                                <input
                                    value={form.collegeLoc}
                                    onChange={(e) => updateField('collegeLoc', e.target.value)}
                                    placeholder="College location"
                                    className="input-field"
                                />
                                {errors.collegeLoc && (
                                    <p className="mt-1 text-xs text-red-500">{errors.collegeLoc}</p>
                                )}
                            </div>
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
                                    {YEARS.map((year) => (
                                        <option key={year} value={year}>
                                            Year {year}
                                        </option>
                                    ))}
                                </select>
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
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                                    className="absolute inset-y-0 right-3 flex items-center text-gray-500 cursor-pointer"
                                >
                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                                    placeholder="Confirm password"
                                    className="input-field pr-10"
                                />
                                <button
                                    type="button"
                                    aria-label={
                                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                                    }
                                    onClick={() => setShowConfirmPassword((v) => !v)}
                                    className="absolute inset-y-0 right-3 flex items-center text-gray-500 cursor-pointer"
                                >
                                    {showConfirmPassword ? (
                                        <EyeOff className="h-4 w-4" />
                                    ) : (
                                        <Eye className="h-4 w-4" />
                                    )}
                                </button>
                                {errors.confirmPassword && (
                                    <p className="mt-1 text-xs text-red-500">{errors.confirmPassword}</p>
                                )}
                            </div>
                        </div>

                        <div>
                            <label className="mb-2 block text-sm font-semibold text-gray-700">
                                Pass Type
                            </label>
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                {PASS_OPTIONS.map((type) => {
                                    const active = form.registrationType === type.id;
                                    return (
                                        <button
                                            key={type.id}
                                            type="button"
                                            onClick={() => updateField('registrationType', type.id)}
                                            className={`rounded-xl border-2 p-4 text-left transition cursor-pointer ${
                                                active
                                                    ? 'border-black bg-black text-white'
                                                    : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                                            }`}
                                        >
                                            <p className="font-semibold">{type.label}</p>
                                            <p
                                                className={`mt-1 text-sm ${
                                                    active ? 'text-green-300' : 'text-gray-500'
                                                }`}
                                            >
                                                Rs {type.amount}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <select
                                value={form.paymentChannel}
                                onChange={(e) => updateField('paymentChannel', e.target.value)}
                                className="input-field bg-white"
                            >
                                <option value="CASH">CASH</option>
                                <option value="ONLINE">ONLINE</option>
                            </select>
                            <input
                                value={form.transactionId}
                                onChange={(e) => updateField('transactionId', e.target.value)}
                                placeholder={
                                    form.paymentChannel === 'ONLINE'
                                        ? 'Transaction ID / UTR (recommended)'
                                        : 'Transaction reference (optional)'
                                }
                                className="input-field"
                            />
                        </div>

                        {form.paymentChannel === 'ONLINE' && (
                            <div className="rounded-xl border border-gray-200 bg-gray-50 p-5 text-center">
                                <p className="mb-2 text-sm text-gray-500">
                                    Scan QR to Pay ({selectedPass.label})
                                </p>
                                <div className="mx-auto mb-3 flex h-52 w-52 items-center justify-center rounded-lg border-2 border-gray-200 bg-white p-2">
                                    <img
                                        src={selectedPass.qrImage}
                                        alt={`Payment QR code for ${selectedPass.label} pass (₹${selectedPass.amount})`}
                                        className="h-full w-full object-contain"
                                    />
                                </div>
                                <p className="text-2xl font-black text-green-600">
                                    ₹ {selectedPass.amount}
                                </p>
                            </div>
                        )}

                        <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                            <label className="block text-sm font-medium text-gray-700">
                                Upload Payment Proof (optional for CASH)
                            </label>
                            {proofFile && proofPreviewUrl && (
                                <div className="mt-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                                    <p>Selected: {proofFile.name}</p>
                                    <a
                                        href={proofPreviewUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline"
                                    >
                                        Preview selected proof
                                    </a>
                                </div>
                            )}
                            <input
                                type="file"
                                accept="image/*"
                                onChange={handleProofUpload}
                                className="mt-3 block w-full text-sm text-gray-700 file:mr-3 file:rounded-md file:border-0 file:bg-black file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-gray-800"
                            />
                        </div>

                        <input
                            value={form.referralSource}
                            onChange={(e) => updateField('referralSource', e.target.value)}
                            placeholder="How did you hear about us? (optional)"
                            className="input-field"
                        />

                        <div className="space-y-1">
                            <div className="flex items-center gap-2 rounded-lg bg-gray-50 p-3">
                                <input
                                    id="onspot-terms"
                                    type="checkbox"
                                    checked={form.acceptedTerms}
                                    onChange={(e) => updateField('acceptedTerms', e.target.checked)}
                                    className="h-4 w-4 accent-black"
                                />
                                <label htmlFor="onspot-terms" className="text-sm text-gray-700">
                                    I agree to the{' '}
                                    <a
                                        href="/terms-and-conditions"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-blue-600 hover:underline"
                                    >
                                        terms and conditions
                                    </a>{' '}
                                    here.
                                </label>
                            </div>
                            {errors.acceptedTerms && (
                                <p className="ml-1 text-xs text-red-500">{errors.acceptedTerms}</p>
                            )}
                        </div>

                        {error && (
                            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full rounded-lg bg-black px-4 py-3 font-semibold text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                        >
                            {loading ? 'Submitting...' : 'Submit On-Spot Registration'}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
