// FAKE case-study dataset — transcribed 1:1 from the prototype. No API yet.
import type { CaseStudyData, RubricRow } from '../types';

export const CASE_STUDY: CaseStudyData = {
  title: 'Strategic Decision-Making · Case Lab',
  course: 'Professional Practice',
  from: 'Dr. Nair',
  selectClosesAt: 'Today · 13:30',
  aiCredits: { individual: 25, group: 10 },
  caseSecs: 105 * 60,
  cases: [
    {
      id: 'cs-001',
      status: 'available',
      mode: 'group',
      title: 'Untangling a Production Outage at Northwind Logistics',
      subject: 'Distributed Systems',
      difficulty: 4,
      durationMins: 90,
      bloom: 'Analyze',
      tags: ['incident-response', 'distributed-systems', 'leadership'],
      scenario:
        'At 03:42 UTC, Northwind Logistics — a regional 3PL with 14 distribution centers — saw its dispatcher console freeze. Within an hour, 1,200 deliveries had stalled; by 06:00 three major accounts escalated to executives. The team must decide at hour nine: keep digging, fail back to the previous deployment, or call in the vendor.',
      context:
        'Northwind ships ~18,000 packages/day. The console is a thin client over Postgres + Redis. Last week the team migrated Redis 6 → 7. The vendor has an active 4-hour support SLA.',
      objectives: [
        'Triage incidents under time pressure with incomplete information.',
        'Balance technical mitigation against customer communication.',
        'Decide when to escalate and when to absorb.',
      ],
      myRole: 'r-sre',
      roles: [
        {
          id: 'r-sre',
          name: 'On-call SRE',
          persona:
            'You are the senior SRE who pushed the Redis 6 → 7 migration last week. You have deep access to logs and deploy history but only a partial view of customer impact. You tend to want to keep digging for root cause — part of your job is balancing that against the need to restore service.',
          tasks: [
            'Reconstruct the deployment timeline.',
            'Identify the failure mode in the logs.',
            'Recommend a rollback or roll-forward path.',
          ],
        },
        {
          id: 'r-cs',
          name: 'Customer Success Lead',
          persona: 'Owns the top 3 accounts who are escalating.',
          tasks: [
            'Draft communications for the escalated accounts.',
            'Decide cadence and tone of updates.',
          ],
        },
        {
          id: 'r-vpe',
          name: 'VP of Engineering',
          persona: 'Reports to the CEO. Has to make the call.',
          tasks: [
            'Weigh the SRE and CS positions.',
            'Decide whether to call the vendor or sit tight.',
          ],
        },
      ],
      facilitator: [
        "You're the on-call SRE at Northwind. It's hour nine of the outage — the console is still frozen for 1,200 deliveries. In a sentence or two: what's the first thing you check, and why?",
        'Good instinct. Logs show a spike in Redis connection timeouts right after the 6 → 7 migration window. Does that change your read on the failure mode? What’s your hypothesis now?',
        'The VP wants a recommendation in 10 minutes: roll back the migration, roll forward with a hotfix, or call the vendor on the active SLA. Which do you advocate, and why?',
        "Last one — if you roll back and the console doesn't recover, what's your fallback, and how do you keep Customer Success informed while you work?",
      ],
      groupMembers: [
        { name: 'You', roleId: 'r-sre', me: true },
        { name: 'Priya R.', roleId: 'r-cs', av: 'PR' },
        { name: 'Arjun K.', roleId: 'r-vpe', av: 'AK' },
      ],
      groupScript: [
        {
          who: 'ai',
          text: 'You’re now together as the incident team. You have 30 minutes to agree on a single recommendation for the CEO. Start by each stating your position in one line.',
        },
        {
          who: 'Arjun K.',
          text: 'As VP, I lean toward rolling back — we can’t keep 1,200 deliveries stalled while we debug. But I want the SRE’s confidence level first.',
        },
        {
          who: 'Priya R.',
          text: 'From the customer side, the three escalated accounts need a commitment in the next 15 minutes regardless of which path we pick. Silence is what’s hurting us.',
        },
      ],
      report: {
        individualScore: 82,
        dimensions: [33, 86, 90, 78],
        strengths: [
          'Triaged from evidence before committing to a fix',
          'Tied the technical call to customer impact',
          'Stated a clear, defensible recommendation',
        ],
        improve: [
          'Quantify the rollback risk before recommending it',
          'Define your fallback trigger more concretely',
        ],
        rubric: [
          { criterion: 'Incident Reasoning', level: 3, status: 'Exceeded' },
          { criterion: 'Risk Assessment', level: 2, status: 'Met' },
          { criterion: 'Decision Clarity', level: 3, status: 'Exceeded' },
          { criterion: 'Role Fidelity', level: 3, status: 'Exceeded' },
        ],
        findings: [
          {
            head: 'What you did well',
            items: [
              'Worked from the metrics before proposing a fix.',
              'Connected the technical call to the three escalated accounts.',
              'Committed to a clear recommendation with a fallback.',
            ],
          },
          {
            head: 'Where to push further',
            items: [
              'Put a number on the rollback downside, not just a direction.',
              'Specify the exact signal that would trigger your fallback.',
            ],
          },
        ],
        group: {
          overall: 86,
          strengths: [
            'Deep interdisciplinary integration',
            'Thorough scenario analysis',
            'Effective role collaboration',
          ],
          improve: ['Enhance balanced participation', 'Streamline individual contributions'],
          rubric: [
            { criterion: 'Collaborative Problem Solving', level: 3, status: 'Exceeded' },
            { criterion: 'Role Integration', level: 3, status: 'Exceeded' },
            { criterion: 'Discussion Depth', level: 3, status: 'Exceeded' },
            { criterion: 'Balanced Participation', level: 2, status: 'Met' },
            { criterion: 'Case Coverage', level: 3, status: 'Exceeded' },
          ],
          contributions: {
            You: [33, 86, 90, 78],
            'Priya R.': [31, 79, 86, 86],
            'Arjun K.': [34, 88, 93, 90],
          },
          contributionLabels: [
            'Participation Frequency',
            'Content Quality',
            'Role Effectiveness',
            'Collaboration Skills',
          ],
        },
      },
    },
    {
      id: 'cs-002',
      status: 'available',
      mode: 'solo',
      title: 'Pricing the New Tier · SaaS Platform Strategy',
      subject: 'Go-to-Market Strategy',
      difficulty: 5,
      durationMins: 120,
      bloom: 'Evaluate',
      tags: ['pricing', 'go-to-market', 'finance'],
      scenario:
        'Atlas Workspace, a 6-year-old SaaS platform, has hit $48M ARR with two tiers (Team $12/seat, Business $24/seat). The new CRO wants a Premium tier at $48/seat for the enterprise mid-market. Finance models +$9M ARR; Product fears Business cannibalization; Sales has promised three accounts the Premium tier in Q4. The board meets in three weeks.',
      context:
        'Churn: Team 8.5%, Business 5.2%. Net dollar retention on Business is 118%. The three Premium-promised accounts represent $1.6M ARR if won.',
      objectives: [
        'Apply pricing-strategy frameworks to a multi-tier SaaS context.',
        'Evaluate expansion revenue vs cannibalization.',
        'Build a defensible recommendation for executives.',
      ],
      myRole: 'r-cro',
      roles: [
        {
          id: 'r-cro',
          name: 'Chief Revenue Officer',
          persona:
            'New to the company. Hired to accelerate ACV. You must build the case for Premium, project bookings under multiple scenarios, and propose discount guardrails.',
          tasks: [
            'Build the case for Premium.',
            'Project bookings under three scenarios.',
            'Propose discount guardrails.',
          ],
        },
      ],
      facilitator: [
        "You're the new CRO at Atlas. The board meets in three weeks and you've promised three accounts a Premium tier in Q4. Make your opening case for Premium in two or three sentences.",
        'Your CPO will argue Premium cannibalizes the Business tier. With Business NDR at 118%, how do you defend against that?',
        "Finance models +$9M ARR but it's optimistic. Give me a conservative and an aggressive scenario — what assumptions move the number most?",
        "Final question: what discount guardrails do you propose so Sales doesn't erode the new tier the moment it launches?",
      ],
      groupMembers: [],
      groupScript: [],
      report: {
        individualScore: 84,
        dimensions: [32, 88, 91, 80],
        strengths: [
          'Built a clear, evidence-led case for the new tier',
          'Quantified expansion vs cannibalization',
          'Proposed concrete discount guardrails',
        ],
        improve: [
          'Tighten the conservative-scenario assumptions',
          'Pre-empt the CPO cannibalization objection earlier',
        ],
        rubric: [
          { criterion: 'Strategic Reasoning', level: 3, status: 'Exceeded' },
          { criterion: 'Use of Evidence', level: 3, status: 'Exceeded' },
          { criterion: 'Scenario Analysis', level: 2, status: 'Met' },
          { criterion: 'Case Coverage', level: 3, status: 'Exceeded' },
        ],
        findings: [
          {
            head: 'Solution highlights',
            items: [
              'Framed Premium pricing against enterprise willingness-to-pay.',
              'Modelled conservative and aggressive bookings scenarios.',
              'Defined guardrails to protect the existing Business tier.',
            ],
          },
          {
            head: 'Reasoning quality',
            items: [
              'Tied each pricing decision to retention and expansion data.',
              'Weighed cannibalization risk explicitly rather than assuming it away.',
            ],
          },
        ],
      },
    },
    {
      id: 'cs-003',
      status: 'completed',
      mode: 'group',
      title: 'The Lossy Compressor · Choosing an Encoding Strategy',
      subject: 'Algorithms & Systems',
      difficulty: 3,
      durationMins: 60,
      bloom: 'Apply',
      tags: ['algorithms', 'systems'],
      scenario:
        'A startup building a sensor-data ingestion service must choose between lossless gzip, lossy delta-encoding, or wavelet compression for 50 sensors emitting 200 readings/sec over a 10 Mbps uplink. The pilot demo is in four weeks.',
      context:
        'Edge devices: Raspberry Pi 4 with limited CPU. Pilot customer accepts <2% reading-level error if it halves bandwidth costs.',
      objectives: [
        'Trade off compression ratio against fidelity loss.',
        'Reason about CPU vs network constraints.',
        'Justify an engineering choice in business terms.',
      ],
      myRole: 'r-eng',
      roles: [
        {
          id: 'r-eng',
          name: 'Lead Engineer',
          persona: 'Has to ship the demo.',
          tasks: ['Compare bandwidth under each strategy.', 'Estimate CPU on edge devices.'],
        },
      ],
      facilitator: [],
      groupMembers: [],
      groupScript: [],
      result: { individualScore: 88, groupScore: 84 },
    },
  ],
};

/** Generic AI follow-up probes (individual phase, after the scripted lines). */
export const CS_PROBES = [
  'Interesting — what’s the biggest risk in that approach, and how would you contain it?',
  'Say more about your reasoning. What evidence are you leaning on?',
  'How would your answer change if that assumption turned out to be wrong?',
  'Who else needs to be informed here, and what exactly would you tell them?',
  'If you had to commit to one decision right now, what would it be — and why?',
];

/** AI probes during the group phase. */
export const GROUP_PROBES = [
  'Good question. What is each role optimising for — where do those goals conflict, and where do they align?',
  'What would have to be true for the group to commit to one recommendation in the time you have?',
  'Reframe it as a trade-off: what are you willing to give up to move forward, and what is non-negotiable?',
];

/** Simulated teammate acknowledgements during the group phase. */
export const PEER_ACKS = [
  'Agreed — let’s fold that into the recommendation.',
  'That works for me; it covers the risk I was worried about.',
  'Fair point. From my role I’d add we should communicate it early.',
  'I can live with that if we set a clear trigger to revisit.',
];

export const CS_DIMS = ['Participation', 'Reasoning', 'Role fidelity', 'Coverage'];
// Max characters for a chat message. Caps the input, the native maxLength, and the counter.
export const CS_MAX = 500;

export const RUBRIC_STATUS: Record<RubricRow['status'], { fg: string; bg: string }> = {
  Exceeded: { fg: '#1A9462', bg: '#E0F2EA' },
  Met: { fg: '#5A3066', bg: '#EFE6F2' },
  'Not met': { fg: '#D83A2A', bg: '#FBE7E2' },
};
