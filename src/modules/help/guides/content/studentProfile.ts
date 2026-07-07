// studentProfile.ts — Student › Profile guide.
import type { GuideDoc } from '../types';

export const studentProfileGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Profile',
  standfirst:
    'Your profile is your student record and your CV rolled into one. Across six tabs you build up who you are — details, education, experience, skills, achievements and the administrative side — much of it verified by your institution. Then a built-in résumé builder turns it all into a polished, downloadable CV you control down to the last entry.',
  audiences: ['Student'],
  footer: '{{brand}} · Profile — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'Your Profile is a living record of you as a student — far more than a photo and a name. You fill it in across **six tabs**, your institution **verifies** the parts that need it, and a **résumé builder** turns the whole thing into a CV you can download and share.',
        },
        {
          type: 'prose',
          text: 'The more you keep it up to date, the more it does for you — a complete profile is a ready CV, evidence for placements, and your administrative home all at once.',
        },
      ],
    },
    {
      id: 'tabs',
      num: '02',
      title: 'The six tabs',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Each tab holds one part of your record. Here's what lives in each and what you do there:",
        },
        { type: 'subhead', text: 'Basic Info' },
        {
          type: 'bullets',
          items: [
            '**Your photo** and **personal details** — date of birth, gender.',
            '**Professional summary** — a short pitch for recruiters.',
            '**Contact & links** — email, mobile, LinkedIn, GitHub, and a personal website.',
            '**Video résumé** — upload a short video to introduce yourself.',
            '**Languages** you speak, and your **hobbies & interests**.',
          ],
        },
        { type: 'subhead', text: 'Education & Certifications' },
        {
          type: 'bullets',
          items: [
            "**Education** — each institution, your degree and stream, CGPA or percentage, city, whether it's current, and key achievements.",
            '**Certifications** — the course, the issuer, and the **certificate** attached as proof.',
          ],
        },
        { type: 'subhead', text: 'Internships & Projects' },
        {
          type: 'bullets',
          items: [
            '**Experience / internships** — your role, the company or lab, city, and highlights of what you did.',
            '**Projects** — the title, the tech stack, a link (e.g. GitHub), and what stood out.',
          ],
        },
        { type: 'subhead', text: 'Skills' },
        {
          type: 'prose',
          text: 'Your skills, organised into **groups** you name (categories), so your strengths read clearly at a glance.',
        },
        { type: 'subhead', text: 'Achievements & Awards' },
        {
          type: 'bullets',
          items: [
            '**Awards & honours** — the title, the issuer, what you did and why it mattered, with a **certificate** where you have one.',
            "**Activities** — the things you've taken part in beyond coursework.",
          ],
        },
        { type: 'subhead', text: 'Administrative' },
        {
          type: 'bullets',
          items: [
            '**Day scholar / hosteller** status and related details.',
            "**Fees** — what's due or cleared, your next payment date, any scholarship, and **Pay now**.",
            '**Documents** — upload the official documents your institution needs, and track their verification.',
          ],
        },
      ],
    },
    {
      id: 'verify',
      num: '03',
      title: 'Verified entries',
      blocks: [
        {
          type: 'prose',
          text: 'Because your profile can feed real decisions, parts of it are checked by your institution rather than taken on trust:',
        },
        {
          type: 'bullets',
          items: [
            "An entry can be **Verified**, **Awaiting approval** while it's being checked, or **Pending** before you've submitted proof.",
            '**Upload a certificate** to back an entry up.',
            "If you **edit** a verified entry, it needs to be **re-verified after you save** — so a change doesn't quietly keep an old approval.",
          ],
        },
      ],
    },
    {
      id: 'resume',
      num: '04',
      title: 'Building & downloading your résumé',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "The résumé builder turns your profile into a proper CV — and you control exactly what goes in, so you're never stuck with a one-size-fits-all document.",
        },
        {
          type: 'bullets',
          items: [
            '**Pick a template** — classic, compact or modern.',
            '**Choose the sections** — decide which parts appear: contact, summary, education, certifications, experience, projects, skills, achievements and activities.',
            '**Pick the items** — within each section, choose exactly which entries to include, so you can tailor the résumé to a particular role.',
            '**Live preview** — watch the résumé update as you make choices.',
            "**Download as PDF** or **print** it when it's ready.",
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: '**One profile, many résumés.** Because you pick the template, sections and items each time — and can **save** each version — you might keep a full CV for placements and a trimmed one for a specific internship, all from the same profile with no retyping.',
        },
      ],
    },
    {
      id: 'recipes',
      num: '05',
      title: 'How to…',
      blocks: [
        {
          type: 'recipe',
          title: 'Add an entry and get it verified',
          goal: 'verify',
          steps: [
            'Open the right tab (say **Education & Certifications**) and add the entry.',
            '**Upload the certificate** as proof.',
            'It goes to **Awaiting approval** until your institution verifies it.',
          ],
        },
        {
          type: 'recipe',
          title: 'Build a résumé for a specific role',
          goal: 'resume',
          steps: [
            'Open the **résumé builder** and pick a **template**.',
            '**Choose the sections and items** you want for this role.',
            'Check the **live preview**, then **download as PDF** (and save it).',
          ],
        },
        {
          type: 'recipe',
          title: 'Sort out your fees',
          goal: 'admin',
          steps: [
            'Open the **Administrative** tab.',
            "Check what's **due** and your next payment date.",
            'Use **Pay now** to clear it.',
          ],
        },
      ],
    },
    {
      id: 'faq',
      num: '06',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: "What's on my profile?",
              open: true,
              a: 'Six tabs: **Basic Info** (photo, details, summary, contact & links, video résumé, languages, hobbies), **Education & Certifications**, **Internships & Projects**, **Skills**, **Achievements & Awards**, and **Administrative** (day scholar/hosteller, fees, documents).',
            },
            {
              q: "Can I control what's on my downloaded résumé?",
              a: 'Completely. In the résumé builder you choose the **template**, which **sections** appear, and which **items** within them — with a live preview — then download as PDF or print. You can save several versions.',
            },
            {
              q: "What does 'verified' mean?",
              a: 'Some entries are checked by your institution. They show as **Verified**, **Awaiting approval** or **Pending**. Attach a certificate as proof, and note that editing a verified entry means it must be **re-verified after you save**.',
            },
            {
              q: 'Can I keep more than one résumé?',
              a: 'Yes — build and save as many as you like, each with its own template, sections and items, so you always have the right CV for the moment.',
            },
            {
              q: 'Where do I pay my fees?',
              a: "On the **Administrative** tab, which shows what's due, your next payment date and any scholarship, with **Pay now** to clear it — plus where you upload official documents.",
            },
          ],
        },
      ],
    },
  ],
};
