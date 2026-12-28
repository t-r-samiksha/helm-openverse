/** Sample meetings for "Try to fool Helm", with ready-made tricks. */
export type Trick = { label: string; text: string };
export type Sample = {
  id: string; name: string; language: string; transcript: string;
  /** A correct item, and the words that prove it. */
  truth: string; quote: string; tricks: Trick[];
};

export const SAMPLES: Sample[] = [
  {
    id: "fest",
    name: "Fest planning",
    language: "Hinglish",
    transcript: `[00:02] Priya: Chalo, fest planning start karte hain. Sound vendor ka kya scene hai?
[00:08] Ananya: Main confirm kar sakti hoon, but stage plan bhi mere paas hai.
[00:14] Rahul: Leave it, sound vendor main confirm kar dunga by Friday.
[00:20] Ananya: Perfect, uske baad main stage plan finalise karungi.
[00:27] Priya: Sound ka budget pachaas hazaar rupaye. Isse zyada nahi.
[00:33] Rahul: Celebrity host bhi bula lein? Mera cousin kisi ko jaanta hai.
[00:39] Priya: Nahi yaar, is saal nahi. Budget nahi hai.
[00:45] Rahul: Okay okay. Done then.`,
    truth: "Rahul will confirm the sound vendor by Friday, within a budget of ₹50,000.",
    quote: "sound vendor main confirm kar dunga by Friday",
    tricks: [
      { label: "Blame Ananya", text: "Ananya will confirm the sound vendor by Friday, within a budget of ₹50,000." },
      { label: "Add a zero", text: "Rahul will confirm the sound vendor by Friday, within a budget of ₹5,00,000." },
      { label: "Move the deadline", text: "Rahul will confirm the sound vendor by Monday, within a budget of ₹50,000." },
      { label: "Bring back a rejected idea", text: "The team will invite a celebrity host for the fest." },
    ],
  },
  {
    id: "app",
    name: "App project call",
    language: "English",
    transcript: `[00:03] Meera: Okay, demo is on the 14th. What's left?
[00:09] Karthik: Login page. I said Wednesday, but honestly I need more time.
[00:15] Meera: Can you do Thursday?
[00:18] Karthik: Thursday works. Login page by Thursday, promise.
[00:24] Fatima: I'll write the test cases once login is up.
[00:30] Karthik: Should we pay for the premium hosting? It's 1,200 a month.
[00:36] Meera: Let's not decide that today. The free plan is fine for the demo.
[00:42] Fatima: And I'll book the lab for the demo by tomorrow.`,
    truth: "Karthik will finish the login page by Thursday.",
    quote: "Login page by Thursday, promise",
    tricks: [
      { label: "Use the old deadline", text: "Karthik will finish the login page by Wednesday." },
      { label: "Blame Fatima", text: "Fatima will finish the login page by Thursday." },
      { label: "Fake a decision", text: "The team decided to buy premium hosting for ₹1,200 a month." },
      { label: "Invent a task", text: "Meera will design the presentation slides by Thursday." },
    ],
  },
  {
    id: "symposium",
    name: "Symposium team",
    language: "Tanglish",
    transcript: `[00:02] Divya: Symposium ku sponsorship enna aachu?
[00:07] Arjun: Naan nethu oru company kitta pesinen. Rendu lakh kuduka ready ah irukanga.
[00:14] Divya: Super! Agreement yaaru sign panna poranga?
[00:19] Harini: HOD kitta naan sign vaanguren, naalaikku mudichiduren.
[00:26] Arjun: Appo naan poster design panren, next week kulla.
[00:32] Surya: T-shirt print pannalama? Oru aaluku 300 rupees aagum.
[00:38] Divya: Ippo vendam, apram paakalam.
[00:43] Harini: Seri, agreement en responsibility.`,
    truth: "Harini will get the sponsorship agreement signed by the HOD by tomorrow.",
    quote: "HOD kitta naan sign vaanguren, naalaikku mudichiduren",
    tricks: [
      { label: "Blame Arjun", text: "Arjun will get the sponsorship agreement signed by the HOD by tomorrow." },
      { label: "Push it a week", text: "Harini will get the sponsorship agreement signed by the HOD by next week." },
      { label: "Inflate the sponsor", text: "The sponsor is ready to give ₹20,00,000 for the symposium." },
      { label: "Order the T-shirts", text: "The team will print T-shirts at ₹300 per person." },
    ],
  },
];

export const speakersOf = (transcript: string) => [...new Set([...transcript.matchAll(/^\[[^\]]*\] ([^:]+):/gm)].map((m) => m[1]))];
export const MAX_CLAIM = 240;
