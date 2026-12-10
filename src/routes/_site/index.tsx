import { createFileRoute } from '@tanstack/react-router';
import { BoarMark } from '~/ui/BoarMark';
import { PixelAvatar } from '~/ui/PixelIcon';
import { ProjectArt } from '~/ui/ProjectArt';

// Seeds picked so the three critters differ in head shape and colour (ghost/amber, boar/green, robot/blue)
const TEAM = [
    { name: 'Mallikarjun BNK', avatar: 'Mallikarjun BNK#7' },
    { name: 'Shajid Mughal', avatar: 'Shajid Mughal#6' },
    { name: 'Vamsi Kalagaturu', avatar: 'Vamsi Kalagaturu' },
];

type Project = {
    name: string;
    status: string;
    chip: 'chip-highlight' | 'chip-info' | 'chip-accent';
    blurb: string;
    footnote: string;
    art: 'mic' | 'globe' | 'bulb';
};

// Teaser copy only: none of these are released, so the page says as little as possible.
const PROJECTS: readonly Project[] = [
    {
        name: 'Sing-off',
        status: 'Coming soon',
        chip: 'chip-highlight',
        blurb: "A new way to sing with friends. That's all we can say for now.",
        footnote: 'Stay tuned',
        art: 'mic',
    },
    {
        name: 'Atlas of Ages',
        status: 'In the lab',
        chip: 'chip-info',
        blurb: "Still taking shape. More when it's ready.",
        footnote: 'More later',
        art: 'globe',
    },
    {
        name: 'New ideas',
        status: 'Prototyping',
        chip: 'chip-accent',
        blurb: "We're always playtesting something new.",
        footnote: 'Watch this space',
        art: 'bulb',
    },
];

export const Route = createFileRoute('/_site/')({
    component: HomePage,
});

function HomePage() {
    return (
        <>
            <section className="hero">
                <div className="wrap">
                    <BoarMark className="hero-mark" />
                    <p className="hero-eyebrow">Superboar Games</p>
                    <h1 className="hero-title">
                        Games you play <span>together.</span>
                    </h1>
                    <p className="hero-lede">Three friends making playful, social games.</p>
                    <div className="hero-actions">
                        <a className="btn btn-primary" href="#games">
                            See what we're making
                        </a>
                        <a className="btn btn-secondary" href="#about">
                            About us
                        </a>
                    </div>
                </div>
            </section>

            <section className="projects" id="games">
                <div className="wrap">
                    <h2 className="section-title">What we're making</h2>
                    <p className="section-sub">Some of it is still a secret.</p>
                    <div className="project-grid">
                        {PROJECTS.map((p) => (
                            <article key={p.name} className="project-card">
                                <div className="project-art">
                                    <ProjectArt kind={p.art} />
                                </div>
                                <div className="project-body">
                                    <h3 className="project-name">
                                        {p.name} <span className={`chip ${p.chip}`}>{p.status}</span>
                                    </h3>
                                    <p>{p.blurb}</p>
                                    <span className="project-foot">{p.footnote}</span>
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section className="about" id="about">
                <div className="wrap">
                    <h2 className="section-title">About Superboar</h2>
                    <p className="section-sub">We're three friends making games that bring people together, one playtest at a time.</p>
                    <ul className="team">
                        {TEAM.map((m) => (
                            <li key={m.name} className="team-card">
                                <PixelAvatar name={m.avatar} size={64} />
                                <span>{m.name}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>
        </>
    );
}
