import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';

const STAFF_IN_CHARGE = [
    { name: 'Dr.K.Ramanathan', role: 'Head of Department', image: '/team/staff1.jpg', linkedin: '#' },
    { name: 'Prof.V.Guruprasad', role: 'Staff Advisor', image: '/team/staff2.jpg', linkedin: '#' },
];

const OFFICE_BEARERS = [
    { name: 'Aswin P', role: 'Secretary', image: '/team/ob1.jpg', linkedin: '#' },
    { name: 'Mukilandren C D', role: 'Joint Secretary', image: '/team/ob2.jpg', linkedin: '#' },
    { name: 'Marish Aadith M', role: 'Treasurer', image: '/team/ob3.jpg', linkedin: '#' },
    { name: 'Manju S', role: 'Joint Treasurer', image: '/team/ob4.jpg', linkedin: '#' },
    { name: 'Sowmitha S', role: 'Documentation Lead', image: '/team/ob5.jpg', linkedin: '#' },
    { name: 'Nithish Kumar A', role: 'Chief Designer', image: '/team/ob6.jpg', linkedin: '#' },
    { name: 'Varunraj V', role: 'Chief Designer', image: '/team/ob7.jpg', linkedin: '#' },
    { name: 'Parameswaran S', role: 'Event Director', image: '/team/ob8.jpg', linkedin: '#' },
    { name: 'Prem K', role: 'Event Director', image: '/team/ob9.jpg', linkedin: '#' },
    { name: 'Hariprasath S', role: 'Media Director', image: '/team/ob10.jpg', linkedin: '#' },
];

const EXECUTIVES = [
    { name: 'Anitha M', role: 'Student Executive', image: '/team/exec1.jpg', linkedin: '#' },
    { name: 'Nidharshan S', role: 'Student Executive', image: '/team/exec2.jpg', linkedin: '#' },
    { name: 'Nivetha R', role: 'Event Executive', image: '/team/exec3.jpg', linkedin: '#' },
    { name: 'Ganesh Moorthi K', role: 'Event Executive', image: '/team/exec4.jpg', linkedin: '#' },
    { name: 'Suresh C', role: 'Financial Executive', image: '/team/exec5.jpg', linkedin: '#' },
    { name: 'Kaushik Kumar S R', role: 'Financial Executive', image: '/team/exec6.jpg', linkedin: '#' },
    { name: 'Aravind A', role: 'Design Executive', image: '/team/exec7.jpg', linkedin: '#' },
    { name: 'Sathish S', role: 'Design Executive', image: '/team/exec8.jpg', linkedin: '#' },
    { name: 'Akilan K', role: 'Media Executive', image: '/team/exec9.jpg', linkedin: '#' },
    { name: 'Harish Ragavan B', role: 'Media Executive', image: '/team/exec10.jpg', linkedin: '#' },
    { name: 'Jayashree K', role: 'Documentation Executive', image: '/team/exec11.jpg', linkedin: '#' },
];

const COORDINATORS = [
    { name: 'Logesh P', role: 'Coordinator', image: '/team/coord1.jpg', linkedin: '#' },
    { name: 'Rasildan R', role: 'Coordinator', image: '/team/coord2.jpg', linkedin: '#' },
    { name: 'Santhosh C', role: 'Coordinator', image: '/team/coord3.jpg', linkedin: '#' },
    { name: 'Harshitha P', role: 'Coordinator', image: '/team/coord4.jpg', linkedin: '#' },
    { name: 'Tamilselvan', role: 'Coordinator', image: '/team/coord5.jpg', linkedin: '#' },
    { name: 'Deowin Mano D', role: 'Coordinator', image: '/team/coord6.jpg', linkedin: '#' },
    { name: 'Ragavi M', role: 'Coordinator', image: '/team/coord7.jpg', linkedin: '#' },
    { name: 'Kiruba M', role: 'Coordinator', image: '/team/coord8.jpg', linkedin: '#' },
    { name: 'Gowtham A', role: 'Coordinator', image: '/team/coord9.jpg', linkedin: '#' },
    { name: 'Sridharshini', role: 'Coordinator', image: '/team/coord10.jpg', linkedin: '#' },
    { name: 'Guruprastha G', role: 'Coordinator', image: '/team/coord11.jpg', linkedin: '#' },
    { name: 'Farhana Hassan', role: 'Coordinator', image: '/team/coord12.jpg', linkedin: '#' },
];

function SectionTitle({ title }) {
    return (
        <div className="text-center mb-10">
            <h2 className="text-xl font-bold uppercase tracking-widest text-gray-900">{title}</h2>
            <div className="mt-2 mx-auto h-[2px] w-32 bg-black" />
        </div>
    );
}

function MemberCard({ member, showLinkedin = false, className = '' }) {
    const [imgSrc, setImgSrc] = useState(member.image);

    useEffect(() => {
        setImgSrc(member.image);
    }, [member.image, member.name]);

    return (
        <div
            className={`flex flex-col items-center p-6 rounded-xl border border-gray-200 bg-white hover:shadow-lg transition-all duration-300 ${className}`}
        >
            <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-gray-200 mb-4 relative">
                <img
                    src={imgSrc}
                    alt={member.name}
                    className="w-full h-full object-cover"
                    onError={() => {
                        setImgSrc(
                            `https://ui-avatars.com/api/?name=${encodeURIComponent(member.name)}&background=f3f4f6&color=111827&size=256&font-size=0.35&bold=true`
                        );
                    }}
                />
            </div>
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide text-center">{member.name}</h3>
            <p className="text-xs text-gray-500 mt-1">{member.role}</p>
            {showLinkedin && member.linkedin && (
                <a
                    href={member.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-gray-300 text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors"
                >
                    <ExternalLink size={14} />
                    <span>Connect</span>
                </a>
            )}
        </div>
    );
}

export default function Team() {
    return (
        <div className="bg-white rounded-2xl border border-gray-200 py-14 px-4 sm:px-6 lg:px-8">
            <div className="max-w-5xl mx-auto">
                <div className="text-center mb-16">
                    <h1 className="text-3xl font-bold text-gray-900">Our Team</h1>
                    <p className="mt-2 text-gray-500 text-sm">Meet the Mechanical Engineering Association</p>
                    <p className="text-gray-400 text-xs mt-1">The dedicated team behind SHACKLES 25-26</p>
                </div>

                <section className="mb-16">
                    <SectionTitle title="Staff-In-Charge" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-lg mx-auto">
                        {STAFF_IN_CHARGE.map((m) => (
                            <MemberCard key={m.name} member={m} showLinkedin={false} />
                        ))}
                    </div>
                </section>

                <section className="mb-16">
                    <SectionTitle title="Office Bearers" />
                    <div className="flex flex-wrap justify-center gap-6">
                        {OFFICE_BEARERS.map((m) => (
                            <MemberCard
                                key={m.name}
                                member={m}
                                showLinkedin
                                className="w-full sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-4.5rem)/4)]"
                            />
                        ))}
                    </div>
                </section>

                <section className="mb-16">
                    <SectionTitle title="Executives" />
                    <div className="flex flex-wrap justify-center gap-6">
                        {EXECUTIVES.map((m) => (
                            <MemberCard
                                key={m.name}
                                member={m}
                                showLinkedin
                                className="w-full sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-4.5rem)/4)]"
                            />
                        ))}
                    </div>
                </section>

                <section className="mb-16">
                    <SectionTitle title="Coordinators" />
                    <div className="flex flex-wrap justify-center gap-6">
                        {COORDINATORS.map((m) => (
                            <MemberCard
                                key={m.name}
                                member={m}
                                showLinkedin
                                className="w-full sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-4.5rem)/4)]"
                            />
                        ))}
                    </div>
                </section>

                <section>
                    <SectionTitle title="The Entire Crew" />
                    <div className="w-full aspect-[21/9] bg-gray-50 rounded-2xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-500">
                        <div className="text-center p-6">
                            <span className="block text-lg font-semibold text-gray-700">Group Photo Placeholder</span>
                            <span className="block text-sm mt-1">
                                Replace this placeholder with the actual team photo.
                            </span>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
