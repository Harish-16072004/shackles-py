export const PASS_PRICING = {
    GENERAL: {
        id: 'GENERAL',
        label: 'General',
        amount: 299,
        packageType: 'EVENT_ONLY',
        codeSuffix: 'G',
        qrImage: '/payment_request/299_qr.webp',
    },
    WORKSHOP: {
        id: 'WORKSHOP',
        label: 'Workshop',
        amount: 199,
        packageType: 'WORKSHOP_ONLY',
        codeSuffix: 'W',
        qrImage: '/payment_request/199_qr.webp',
    },
    COMBO: {
        id: 'COMBO',
        label: 'Combo',
        amount: 449,
        packageType: 'COMBO',
        codeSuffix: 'C',
        qrImage: '/payment_request/449_qr.webp',
    },
};

export const PASS_OPTIONS = [
    PASS_PRICING.GENERAL,
    PASS_PRICING.WORKSHOP,
    PASS_PRICING.COMBO,
];

export const COLLEGES = ['ACGCET', 'PSG Tech', 'CIT', 'GCE Salem', 'Anna University'];
export const DEPARTMENTS = ['Mechanical', 'CSE', 'ECE', 'EEE', 'Civil'];
export const YEARS = ['I', 'II', 'III', 'IV'];
