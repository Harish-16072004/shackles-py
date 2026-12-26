import { Mail, Phone, User, Send, Globe, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';

const INQUIRY_DATA = [
    {
        title: 'General Inquiries',
        contacts: [
            { name: 'General Secretary', phone: '+91 98765 43210' },
            { name: 'Joint Secretary', phone: '+91 98765 43211' },
        ],
        email: 'shackles.acgcet@gmail.com',
    },
    {
        title: 'Registration Support',
        contacts: [{ name: 'Reg Lead 1', phone: '+91 98765 43212' }],
        email: 'shackles.acgcet@gmail.com',
    },
    {
        title: 'Event Queries',
        contacts: [{ name: 'Event Director', phone: '+91 98765 43214' }],
        email: 'shackles.acgcet@gmail.com',
    },
];

export default function Contact() {
    const [formData, setFormData] = useState({ name: '', mobile: '', email: '', message: '' });
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState('');
    const [openSection, setOpenSection] = useState(0);

    const toggleSection = (index) => setOpenSection(openSection === index ? null : index);

    const handleChange = (e) => {
        let value = e.target.value;
        if (e.target.name === 'mobile') value = value.replace(/\D/g, '').slice(0, 10);
        if (e.target.name === 'email') value = value.replace(/\s/g, '');
        setFormData((prev) => ({ ...prev, [e.target.name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        if (formData.name.trim().length < 2) {
            setError('Please enter your name (at least 2 characters).');
            setLoading(false);
            return;
        }
        if (formData.message.trim().length < 10) {
            setError('Please enter a message of at least 10 characters.');
            setLoading(false);
            return;
        }
        if (!/^\d{10}$/.test(formData.mobile)) {
            setError('Please enter a valid 10-digit mobile number.');
            setLoading(false);
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            setError('Please enter a valid email address.');
            setLoading(false);
            return;
        }
        try {
            await api.submitContact(formData);
            setSuccess(true);
            setFormData({ name: '', mobile: '', email: '', message: '' });
            setTimeout(() => setSuccess(false), 5000);
        } catch (err) {
            setError(err.message || 'Failed to send message');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="py-8 flex items-center justify-center">
            <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-2 gap-0 shadow-2xl rounded-2xl overflow-hidden bg-white border border-gray-100">
                <div className="bg-black text-white p-10 flex flex-col justify-between relative overflow-hidden">
                    <div className="space-y-8 z-10">
                        <div>
                            <h5 className="text-gray-400 font-bold tracking-widest text-sm uppercase mb-2">Connect</h5>
                            <h1 className="text-3xl font-bold">Contact Us</h1>
                        </div>
                        <div className="flex gap-4 mt-6">
                            {[
                                { icon: Mail, label: 'Email', href: 'mailto:shacklessymposium@gmail.com' },
                                { icon: Globe, label: 'Facebook', href: '#' },
                                { icon: Globe, label: 'Instagram', href: '#' },
                                { icon: Globe, label: 'Twitter', href: '#' },
                                { icon: Globe, label: 'LinkedIn', href: '#' },
                            ].map((item, idx) => (
                                <a
                                    key={idx}
                                    href={item.href}
                                    aria-label={item.label}
                                    className="w-10 h-10 rounded-lg bg-gray-900 border border-gray-800 flex items-center justify-center hover:bg-white hover:text-black hover:border-white transition-all duration-300"
                                >
                                    <item.icon size={18} />
                                </a>
                            ))}
                        </div>
                    </div>

                    <div className="mt-12 w-full h-64 bg-gray-900 rounded-xl overflow-hidden border border-gray-800 relative group">
                        <iframe
                            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1964.0551946420087!2d78.79385470392388!3d10.09004034689319!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3b0067a028f8a8f9%3A0x9c2484c6df0fb26!2sAlagappa%20Chettiar%20Government%20College%20of%20Engineering%20%26%20Technology.!5e0!3m2!1sen!2sin!4v1771227811562!5m2!1sen!2sin"
                            width="100%"
                            height="100%"
                            style={{ border: 0 }}
                            allowFullScreen
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                            className="absolute inset-0 opacity-60 group-hover:opacity-100 transition-opacity duration-500 rounded-lg filter grayscale group-hover:grayscale-0"
                        />
                        <div className="absolute bottom-4 left-4 bg-white text-black px-3 py-1 text-xs font-bold rounded-sm shadow-lg pointer-events-none">
                            ACGCET, Karaikudi
                        </div>
                    </div>

                    <div className="mt-8 z-10 space-y-3">
                        {INQUIRY_DATA.map((item, idx) => (
                            <div
                                key={idx}
                                className={`border rounded-xl transition-all duration-300 overflow-hidden ${
                                    openSection === idx
                                        ? 'border-purple-600 bg-gray-900/80 shadow-[0_0_15px_rgba(147,51,234,0.15)]'
                                        : 'border-gray-800 bg-gray-900/50 hover:border-gray-600'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => toggleSection(idx)}
                                    className="w-full flex justify-between items-center p-4 text-left bg-transparent cursor-pointer"
                                >
                                    <span
                                        className={`font-semibold text-sm uppercase tracking-wide ${
                                            openSection === idx ? 'text-purple-400' : 'text-gray-200'
                                        }`}
                                    >
                                        {item.title}
                                    </span>
                                    {openSection === idx ? (
                                        <ChevronUp size={16} className="text-purple-400" />
                                    ) : (
                                        <ChevronDown size={16} className="text-gray-400" />
                                    )}
                                </button>
                                <div
                                    className={`overflow-hidden transition-all duration-300 ease-in-out ${
                                        openSection === idx ? 'max-h-60 opacity-100' : 'max-h-0 opacity-0'
                                    }`}
                                >
                                    <div className="p-4 pt-0 border-t border-gray-800/50 text-sm text-gray-300 space-y-3">
                                        {item.contacts.map((contact, cIdx) => (
                                            <div
                                                key={cIdx}
                                                className="flex justify-between items-center pb-2 border-b border-gray-800 last:border-0 last:pb-0"
                                            >
                                                <span>{contact.name}</span>
                                                <a
                                                    href={`tel:${contact.phone}`}
                                                    className="font-mono text-purple-300 hover:text-purple-200"
                                                >
                                                    {contact.phone}
                                                </a>
                                            </div>
                                        ))}
                                        <div className="pt-2 flex justify-end">
                                            <a
                                                href={`mailto:${item.email}`}
                                                className="text-xs text-gray-400 hover:text-white transition-colors"
                                            >
                                                {item.email}
                                            </a>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="p-10 lg:p-14 bg-white flex flex-col justify-center">
                    <div className="mb-8">
                        <h2 className="text-2xl font-bold text-gray-900 uppercase tracking-wide">Send a Message</h2>
                        <div className="h-1 w-16 bg-black mt-2" />
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="group relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <User className="h-5 w-5 text-gray-400 group-focus-within:text-black transition-colors" />
                            </div>
                            <input
                                type="text"
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                placeholder="Name"
                                required
                                className="w-full pl-10 pr-3 py-3 border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:border-black focus:ring-1 focus:ring-black outline-hidden transition-all placeholder:text-gray-400"
                            />
                        </div>

                        <div className="group relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Phone className="h-5 w-5 text-gray-400 group-focus-within:text-black transition-colors" />
                            </div>
                            <input
                                type="tel"
                                name="mobile"
                                value={formData.mobile}
                                onChange={handleChange}
                                placeholder="Mobile"
                                required
                                className="w-full pl-10 pr-3 py-3 border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:border-black focus:ring-1 focus:ring-black outline-hidden transition-all placeholder:text-gray-400"
                            />
                        </div>

                        <div className="group relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Mail className="h-5 w-5 text-gray-400 group-focus-within:text-black transition-colors" />
                            </div>
                            <input
                                type="email"
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                placeholder="Email"
                                required
                                className="w-full pl-10 pr-3 py-3 border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:border-black focus:ring-1 focus:ring-black outline-hidden transition-all placeholder:text-gray-400"
                            />
                        </div>

                        <textarea
                            rows={4}
                            name="message"
                            value={formData.message}
                            onChange={handleChange}
                            placeholder="Your Message"
                            required
                            className="w-full p-3 border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:border-black focus:ring-1 focus:ring-black outline-hidden transition-all placeholder:text-gray-400 resize-none"
                        />

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-black hover:bg-gray-900 text-white font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition-all shadow-lg disabled:opacity-70 cursor-pointer"
                        >
                            {loading ? (
                                <span>Sending...</span>
                            ) : (
                                <>
                                    <span>Submit</span>
                                    <Send size={18} />
                                </>
                            )}
                        </button>

                        {success && (
                            <div className="p-3 bg-green-50 text-green-700 text-sm text-center rounded-sm border border-green-200">
                                Request sent successfully!
                            </div>
                        )}
                        {error && (
                            <div className="p-3 bg-red-50 text-red-700 text-sm text-center rounded-sm border border-red-200">
                                {error}
                            </div>
                        )}
                    </form>
                </div>
            </div>
        </div>
    );
}
