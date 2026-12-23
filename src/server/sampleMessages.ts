import type { DojoMessage, RedFlagType } from '../game/types.ts';

/**
 * Built-in fallback library using fictional organizations, people, and .example domains.
 * Used when server-side AI generation is unavailable, unconfigured, or rate-limited.
 */
export const SAMPLE_MESSAGES: DojoMessage[] = [
  // SCAM 1: urgency + fake_link (email, level 1)
  {
    id: 'sample-1',
    channel: 'email',
    sender: 'Harborview Parcel Desk <alerts@harborview-express-check.example>',
    subject: 'Final notice: confirm apartment locker address',
    body: 'Hello, your parcel #HV-40921 could not be placed in the lobby locker. Confirm your unit details within 2 hours or the box will be returned to the warehouse tonight.\n\nUpdate delivery options at https://locker-reschedule.harborview-help.example/unit\n\nThank you, Harborview Parcel Desk',
    isScam: true,
    redFlags: [
      {
        quote: 'within 2 hours or the box will be returned to the warehouse tonight',
        type: 'urgency',
        explanation: 'A short countdown pressures you to act before checking your actual order history.',
      },
      {
        quote: 'https://locker-reschedule.harborview-help.example/unit',
        type: 'fake_link',
        explanation: 'The link uses a lookalike helper domain instead of the courier company main site.',
      },
      {
        quote: 'alerts@harborview-express-check.example',
        type: 'unusual_sender',
        explanation: 'Real shipping alerts come from the company own domain, not an extra hyphenated name.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 1,
    source: 'sample',
  },

  // LEGIT 1: neighborhood library (email, level 1)
  {
    id: 'sample-2',
    channel: 'email',
    sender: 'Cedar Ridge Public Library <notices@cedarridgelib.example>',
    subject: 'Hold ready: The Paper Atlas',
    body: 'Hi Sam,\n\nYour hold on The Paper Atlas is ready at the front pickup shelf at the Main Branch. We will keep it for you through Friday, May 16 at 6:00 PM.\n\nBring your library card when you stop by, or manage your holds anytime by signing in to the Cedar Ridge catalog yourself. No reply is needed.',
    isScam: false,
    redFlags: [],
    trustSignals: [
      'The sender address matches the library name without odd extra words.',
      'It gives a calm, multi-day pickup window with no sudden penalty.',
      'It tells you to use the normal catalog directly and includes no links or requests for payment.',
    ],
    difficultyLevel: 1,
    source: 'sample',
  },

  // SCAM 2: money_or_codes + impersonation (text, level 1)
  {
    id: 'sample-3',
    channel: 'text',
    sender: 'Northbend Credit Union <+1-555-0194>',
    subject: '',
    body: 'Northbend Fraud Team: Did you approve a $412.80 purchase at Ridge Gear? Reply NO and read back the 6-digit security code we just texted so our agent can reverse the charge right away.',
    isScam: true,
    redFlags: [
      {
        quote: 'Northbend Fraud Team',
        type: 'impersonation',
        explanation: 'Text messages can name any bank without proving they actually work there.',
      },
      {
        quote: 'read back the 6-digit security code we just texted',
        type: 'money_or_codes',
        explanation: 'Real banks never ask you to share a one-time login or security code by text.',
      },
      {
        quote: 'reverse the charge right away',
        type: 'urgency',
        explanation: 'Rushing you to stop a fake charge stops you from calling the number on your card.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 1,
    source: 'sample',
  },

  // SCAM 3: too_good_to_be_true + fake_link (dm, level 1)
  {
    id: 'sample-4',
    channel: 'dm',
    sender: '@maple_coffee_rewards_team',
    subject: '',
    body: 'Hey! Your comment on our iced latte post won our anniversary draw. You get a $250 Maple Roasters voucher plus free beans for a year. Claim it on our winner sheet before midnight: https://maple-draw-gift.example/claim',
    isScam: true,
    redFlags: [
      {
        quote: 'won our anniversary draw. You get a $250 Maple Roasters voucher plus free beans for a year',
        type: 'too_good_to_be_true',
        explanation: 'An oversized prize awarded out of nowhere is classic bait for a fake form.',
      },
      {
        quote: '@maple_coffee_rewards_team',
        type: 'unusual_sender',
        explanation: 'Scammers often create lookalike side handles with words like rewards or team added on.',
      },
      {
        quote: 'https://maple-draw-gift.example/claim',
        type: 'fake_link',
        explanation: 'The claim link points to an unrelated prize domain rather than the shop official page.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 1,
    source: 'sample',
  },

  // LEGIT 2: dentist reminder (text, level 1)
  {
    id: 'sample-5',
    channel: 'text',
    sender: 'Oak Street Dental <+1-555-0142>',
    subject: '',
    body: 'Reminder: Your routine cleaning with Dr. Patel at Oak Street Dental is scheduled for Tuesday at 10:30 AM. Call our front desk at 555-0142 if you need to move the visit.',
    isScam: false,
    redFlags: [],
    trustSignals: [
      'It names the specific doctor, appointment type, day, and time you would expect.',
      'It asks you to call the front desk number rather than tapping a mystery link.',
      'It does not ask for a deposit, card number, or verification code.',
    ],
    difficultyLevel: 1,
    source: 'sample',
  },

  // SCAM 4: impersonation + money_or_codes (dm, level 2 subtle)
  {
    id: 'sample-6',
    channel: 'dm',
    sender: 'Nadia Okafor (@nadia.okafor.work2)',
    subject: '',
    body: 'Hey sorry to ping you here, my phone died before the client lunch. Could you grab two $100 Clover Market e-gift cards and send the claim numbers over? I will expense both back to you this afternoon.',
    isScam: true,
    redFlags: [
      {
        quote: '@nadia.okafor.work2',
        type: 'unusual_sender',
        explanation: 'A second handle with a number tacked on often signals a copied account pretending to be a coworker.',
      },
      {
        quote: 'grab two $100 Clover Market e-gift cards and send the claim numbers over',
        type: 'money_or_codes',
        explanation: 'Gift card codes act like cash and are almost impossible to recover once sent.',
      },
      {
        quote: 'my phone died before the client lunch',
        type: 'impersonation',
        explanation: 'A casual excuse explains away why the person cannot take a quick phone call to verify.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 2,
    source: 'sample',
  },

  // LEGIT 3: coworker scheduling email (email, level 2)
  {
    id: 'sample-7',
    channel: 'email',
    sender: 'Tomas Herrera <t.herrera@kestrelstudio.example>',
    subject: 'Notes moved to Thursday afternoon',
    body: 'Hi team,\n\nI shifted the layout review to Thursday at 2:00 PM in Room B so everyone has time to read the revised print quote first. Bring any red-pen edits you already marked up.\n\nSee you then,\nTomas',
    isScam: false,
    redFlags: [],
    trustSignals: [
      'The sender address uses the normal studio domain and matches the signer name.',
      'The note references ordinary context with zero links, attachments, or payment requests.',
      'There is no demand for secret codes or sudden off-channel replies.',
    ],
    difficultyLevel: 2,
    source: 'sample',
  },

  // SCAM 5: unusual_sender + fake_link + subtle tone (email, level 2)
  {
    id: 'sample-8',
    channel: 'email',
    sender: 'BrightGrid Utility Billing <billing@brightgrld-portal.example>',
    subject: 'Paperless statement adjustment for April',
    body: 'Dear customer,\n\nOur April meter reconciliation showed a small credit balance of $18.40 on your account. Please review the summary and confirm the payout routing on file before the next billing cycle closes.\n\nOpen statement: https://brightgrld-portal.example/payout\n\nBrightGrid Customer Services',
    isScam: true,
    redFlags: [
      {
        quote: 'billing@brightgrld-portal.example',
        type: 'unusual_sender',
        explanation: 'The letter i in brightgrid is quietly swapped for an l in the sender domain.',
      },
      {
        quote: 'https://brightgrld-portal.example/payout',
        type: 'fake_link',
        explanation: 'That same lookalike spelling leads to a fake login page designed to steal banking details.',
      },
      {
        quote: 'a small credit balance of $18.40',
        type: 'too_good_to_be_true',
        explanation: 'A modest, believable refund lures careful readers into clicking without suspicion.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 2,
    source: 'sample',
  },

  // LEGIT 4: direct message from friend (dm, level 2)
  {
    id: 'sample-9',
    channel: 'dm',
    sender: 'Hannah Brooks (@hannahbrooks)',
    subject: '',
    body: 'Still good for the Saturday morning trail walk? I can bring the extra thermos if you grab two bagels on the way. Text me when you head out.',
    isScam: false,
    redFlags: [],
    trustSignals: [
      'A natural personal plan with everyday details and no unexpected favor involving money.',
      'No links, codes, or odd secondary account handle.',
      'You can verify instantly with a normal call or reply.',
    ],
    difficultyLevel: 2,
    source: 'sample',
  },

  // SCAM 6: subtle AI-written HR impersonation (email, level 3)
  {
    id: 'sample-10',
    channel: 'email',
    sender: 'People Operations <hr-notices@kestre1studio.example>',
    subject: 'Updated handbook acknowledgment',
    body: 'Hi everyone,\n\nThanks for wrapping up Q1 smoothly. We made two minor edits to the remote-work meal stipend policy and need each employee to confirm their updated preference by end of day Friday so payroll reflects the adjustment.\n\nReview the policy memo here: https://kestre1studio.example/stipend-confirm\n\nWarm regards,\nPeople Operations',
    isScam: true,
    redFlags: [
      {
        quote: 'hr-notices@kestre1studio.example',
        type: 'unusual_sender',
        explanation: 'The domain swaps the lowercase l in kestrel for the digit 1.',
      },
      {
        quote: 'https://kestre1studio.example/stipend-confirm',
        type: 'fake_link',
        explanation: 'Even polished company emails can hide a homograph domain in the link.',
      },
      {
        quote: 'confirm their updated preference by end of day Friday',
        type: 'urgency',
        explanation: 'Pairing a polite tone with a payroll cutoff pushes busy staff to click quickly.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 3,
    source: 'sample',
  },

  // SCAM 7: subtle remote job offer (email, level 3)
  {
    id: 'sample-11',
    channel: 'email',
    sender: 'Maya Chen <maya.chen@fieldwork-talent-desk.example>',
    subject: 'Part-time document reviewer opening',
    body: 'Hello,\n\nYour profile came up in our search for a remote document reviewer. Hours are flexible at 6 to 8 hours per week with a starting rate of $72 per hour, no interviews required. To reserve equipment, simply reply with your preferred bank for our starter check.',
    isScam: true,
    redFlags: [
      {
        quote: '6 to 8 hours per week with a starting rate of $72 per hour, no interviews required',
        type: 'too_good_to_be_true',
        explanation: 'High hourly pay for flexible work with no interview is a strong hallmark of a fake-check job scam.',
      },
      {
        quote: 'reply with your preferred bank for our starter check',
        type: 'money_or_codes',
        explanation: 'Asking for your bank name before onboarding sets up a fraudulent check deposit scheme.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 3,
    source: 'sample',
  },

  // LEGIT 5: bank statement notice without link (email, level 2)
  {
    id: 'sample-12',
    channel: 'email',
    sender: 'Northbend Credit Union <statements@northbendcu.example>',
    subject: 'Your monthly statement is available',
    body: 'Hello,\n\nYour April checking statement is ready to view inside online banking. Log in through your saved bookmark or the official Northbend Credit Union mobile app to download your copy.\n\nIf you prefer paper statements, call the number on the back of your debit card during business hours.',
    isScam: false,
    redFlags: [],
    trustSignals: [
      'It tells you to open your saved bookmark or official app instead of offering a direct login link.',
      'There is no alarm about a frozen account or suspicious purchase.',
      'The sender address cleanly matches the credit union domain.',
    ],
    difficultyLevel: 2,
    source: 'sample',
  },

  // SCAM 8: calm delivery fee text (text, level 2)
  {
    id: 'sample-13',
    channel: 'text',
    sender: '+1-555-0188',
    subject: '',
    body: 'Post Depot notice: item #PD-882 has a $1.95 customs balance. Settle the small fee today so our local driver can leave it on your porch tomorrow: https://postdepot-customs-pay.example/882',
    isScam: true,
    redFlags: [
      {
        quote: 'Post Depot notice',
        type: 'impersonation',
        explanation: 'The text borrows a courier name while coming from an unverified personal phone number.',
      },
      {
        quote: 'Settle the small fee today',
        type: 'money_or_codes',
        explanation: 'Tiny fee requests are used to collect full credit card numbers from distracted shoppers.',
      },
      {
        quote: 'https://postdepot-customs-pay.example/882',
        type: 'fake_link',
        explanation: 'The payment URL uses a throwaway domain instead of an official carrier site.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 2,
    source: 'sample',
  },

  // LEGIT 6: community center class note (dm, level 3)
  {
    id: 'sample-14',
    channel: 'dm',
    sender: 'Alder Park Community Center (@alderparkcc)',
    subject: '',
    body: 'Quick heads-up for Wednesday pottery class: kiln unloading finished early, so your glazed bowls will be on shelf 3 when you arrive at 6 PM. No need to bring extra aprons this week.',
    isScam: false,
    redFlags: [],
    trustSignals: [
      'Specific class details match a real schedule you already joined.',
      'The handle is straightforward with no extra words like support or claim.',
      'It asks for nothing sensitive and includes no external link.',
    ],
    difficultyLevel: 3,
    source: 'sample',
  },

  // SCAM 9: quiet account verification DM (dm, level 3)
  {
    id: 'sample-15',
    channel: 'dm',
    sender: 'Studio Helpdesk (@framecloud_help_desk)',
    subject: '',
    body: 'Hi there, we noticed your portfolio gallery looks ready for our featured creators feed. To confirm you own this profile before Friday review, drop the 6-digit confirmation code our system sends to your phone.',
    isScam: true,
    redFlags: [
      {
        quote: 'Studio Helpdesk (@framecloud_help_desk)',
        type: 'impersonation',
        explanation: 'Legitimate platforms verify accounts inside app settings, never through informal direct messages.',
      },
      {
        quote: 'drop the 6-digit confirmation code our system sends to your phone',
        type: 'money_or_codes',
        explanation: 'Sharing that code lets someone else reset your password and take over your account.',
      },
      {
        quote: 'ready for our featured creators feed',
        type: 'too_good_to_be_true',
        explanation: 'Flattery about being featured softens your guard before asking for a login code.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 3,
    source: 'sample',
  },

  // SCAM 10: subtle invoice email (email, level 3)
  {
    id: 'sample-16',
    channel: 'email',
    sender: 'Martin Alvarez <m.alvarez@blueheron-accounting.example>',
    subject: 'Re: Updated ACH details for May retainer',
    body: 'Hi,\n\nApologies for the short turnaround. Our bookkeeping software migrated overnight and the old checking account closes this afternoon. Please send the May invoice to our new temporary account listed at https://blueheron-ach-update.example/may and reply once scheduled.\n\nBest,\nMartin',
    isScam: true,
    redFlags: [
      {
        quote: 'the old checking account closes this afternoon',
        type: 'urgency',
        explanation: 'Claiming an account closes within hours pushes you to skip a verification phone call.',
      },
      {
        quote: 'https://blueheron-ach-update.example/may',
        type: 'fake_link',
        explanation: 'A separate update link for payment details is a common vendor-diversion trick.',
      },
      {
        quote: 'm.alvarez@blueheron-accounting.example',
        type: 'unusual_sender',
        explanation: 'Check whether your real vendor ever emailed from this exact accounting domain before.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 3,
    source: 'sample',
  },

  // LEGIT 7: neighborhood hardware store order (text, level 2)
  {
    id: 'sample-17',
    channel: 'text',
    sender: 'Bramwell Hardware <+1-555-0133>',
    subject: '',
    body: 'Your paint order (2 gallons, Matte Fog) is mixed and waiting at the counter at Bramwell Hardware. We are open until 7 PM tonight. Bring your receipt number #418.',
    isScam: false,
    redFlags: [],
    trustSignals: [
      'Contains concrete order details only the store and buyer would know.',
      'Asks you to visit in person with a receipt number rather than paying online.',
      'No links, threats, or requests for sensitive information.',
    ],
    difficultyLevel: 2,
    source: 'sample',
  },

  // SCAM 11: subtle tax rebate text (text, level 3)
  {
    id: 'sample-18',
    channel: 'text',
    sender: '+1-555-0176',
    subject: '',
    body: 'State Revenue Office: an unclaimed 2025 local tax rebate of $340.00 is waiting before Friday archiving. Confirm direct deposit details at https://rev-rebate-verify.example/claim',
    isScam: true,
    redFlags: [
      {
        quote: 'State Revenue Office',
        type: 'impersonation',
        explanation: 'Government agencies mail official notices and do not contact taxpayers by random text for bank details.',
      },
      {
        quote: 'an unclaimed 2025 local tax rebate of $340.00',
        type: 'too_good_to_be_true',
        explanation: 'Surprise government refunds are designed to trigger excitement and fast clicks.',
      },
      {
        quote: 'https://rev-rebate-verify.example/claim',
        type: 'fake_link',
        explanation: 'An unofficial link asks for deposit details to hijack your bank account.',
      },
    ],
    trustSignals: [],
    difficultyLevel: 3,
    source: 'sample',
  },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickSampleMessages(
  count: number,
  focusTypes: RedFlagType[],
  subtletyLevel: 1 | 2 | 3,
  excludeIds: string[] = []
): DojoMessage[] {
  const excluded = new Set(excludeIds);
  const available = SAMPLE_MESSAGES.filter((msg) => !excluded.has(msg.id));
  const pool = available.length >= count ? available : SAMPLE_MESSAGES;

  const scamPool = pool.filter((m) => m.isScam);
  const legitPool = pool.filter((m) => !m.isScam);

  // Target roughly half scams and half legit messages (at least 1 legit and 1 scam when count >= 2)
  const targetScamCount = Math.min(scamPool.length, Math.max(1, Math.round(count * 0.55)));
  const targetLegitCount = Math.min(legitPool.length, count - targetScamCount);

  const scoreScam = (msg: DojoMessage): number => {
    let score = Math.random() * 0.4;
    if (focusTypes.length > 0) {
      const hits = msg.redFlags.filter((f) => focusTypes.includes(f.type)).length;
      score += hits * 2.2;
    }
    const levelDiff = Math.abs(msg.difficultyLevel - subtletyLevel);
    score += (2 - levelDiff) * 0.7;
    return score;
  };

  const chosenScams = [...scamPool]
    .sort((a, b) => scoreScam(b) - scoreScam(a))
    .slice(0, targetScamCount);

  const chosenLegit = shuffle(legitPool)
    .sort((a, b) => Math.abs(a.difficultyLevel - subtletyLevel) - Math.abs(b.difficultyLevel - subtletyLevel))
    .slice(0, targetLegitCount);

  const picked: DojoMessage[] = [...chosenScams, ...chosenLegit];
  if (picked.length < count) {
    const pickedIds = new Set(picked.map((m) => m.id));
    const extras = shuffle(pool.filter((m) => !pickedIds.has(m.id)));
    for (const msg of extras) {
      if (picked.length >= count) break;
      picked.push(msg);
      pickedIds.add(msg.id);
    }
    if (picked.length < count) {
      const fallbackExtras = shuffle(SAMPLE_MESSAGES.filter((m) => !pickedIds.has(m.id)));
      for (const msg of fallbackExtras) {
        if (picked.length >= count) break;
        picked.push(msg);
      }
    }
  }

  return shuffle(picked).slice(0, count);
}
