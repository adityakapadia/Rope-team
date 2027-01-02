import type { Miss, Steady } from "./report";
import type { LateNote, Reason } from "./rules";
import type { Zone } from "./time";

export const LANGS = ["en", "hi"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "rope_lang";
export const asLang = (v: unknown): Lang => (v === "hi" ? "hi" : "en");

const clock = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return { h, short: `${h % 12 || 12}:${String(m % 60).padStart(2, "0")}` };
};
/** Without the part of day, for places where it is obvious: 23:20 -> "11:20" */
export const shortTime = (min: number) => clock(min).short;
const hm = (min: number) => { const m = Math.round(min); return { h: Math.floor(m / 60), m: m % 60 }; };
const monthIndex = (s: string) => Number(s.slice(5, 7)) - 1;
const weekdayIndex = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const HI_MONTHS = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
const HI_SHORT = ["जन", "फ़र", "मार्च", "अप्रै", "मई", "जून", "जुला", "अग", "सितं", "अक्टू", "नवं", "दिसं"];
const HI_DAYS = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const HI_REASONS: Record<Reason, string> = { work: "काम", travel: "यात्रा", family: "परिवार", health: "स्वास्थ्य", phone: "मोबाइल", other: "अन्य", private: "निजी" };
const EN_REASONS: Record<Reason, string> = { work: "Work", travel: "Travel", family: "Family", health: "Health", phone: "Phone", other: "Other", private: "Private" };

const HI_NIGHTS = ["रविवार रात", "सोमवार रात", "मंगलवार रात", "बुधवार रात", "गुरुवार रात", "शुक्रवार रात", "शनिवार रात"];
const EN_NIGHTS = EN_DAYS.map((d) => `${d} night`);
const HI_ZONES: Record<Zone, string> = {
  "Asia/Kolkata": "भारत", "America/New_York": "USA, New York (Eastern)", "America/Chicago": "USA, Chicago (Central)", "America/Denver": "USA, Denver (Mountain)",
  "America/Phoenix": "USA, Phoenix (Arizona)", "America/Los_Angeles": "USA, Los Angeles (Pacific)", "America/Anchorage": "USA, Alaska", "Pacific/Honolulu": "USA, Hawaii",
  "America/Toronto": "Canada, Toronto", "Europe/London": "UK", "Europe/Berlin": "Germany", "Asia/Dubai": "Dubai", "Asia/Singapore": "Singapore", "Australia/Sydney": "Australia, Sydney",
};
const EN_ZONES: Record<Zone, string> = { ...HI_ZONES, "Asia/Kolkata": "India" };

const hiTime = (min: number) => {
  const { h, short } = clock(min);
  return `${h < 4 || h >= 20 ? "रात" : h < 12 ? "सुबह" : h < 16 ? "दोपहर" : "शाम"} ${short}`;
};
const hiDuration = (min: number) => { const { h, m } = hm(min); return !h ? `${m} मिनट` : m ? `${h} घं ${m} मि` : `${h} घंटे`; };
const hiMonth = (s: string) => HI_MONTHS[monthIndex(s)]!;
const hiDay = (d: string) => `${Number(d.slice(8))} ${hiMonth(d)}`;

const hi = {
  app: "रोप टीम", tagline: "एक रस्सी, एक चोटी, 365 दिन", motto: "एक रस्सी, एक चोटी",
  time: hiTime, duration: hiDuration, month: hiMonth, day: hiDay,
  monthShort: (s: string) => HI_SHORT[monthIndex(s)]!,
  weekday: (d: string) => HI_DAYS[weekdayIndex(d)]!,
  reasons: HI_REASONS,
  today: "आज", yesterday: "कल", prevDay: "पिछला दिन", nextDay: "अगला दिन", prevMonth: "पिछला महीना", nextMonth: "अगला महीना",
  no: "नहीं", wait: "रुकिए…", loading: "खुल रहा है", language: "भाषा",
  nights: HI_NIGHTS, zones: HI_ZONES as Record<string, string>,
  nav: { label: "मुख्य", board: "टोली", report: "विश्लेषण", year: "सफ़र", me: "मैं", settings: "सेटिंग", admin: "एडमिन" },
  ask: {
    label: "आज की एंट्री", hello: (name: string, minutes: number) => `${minutes < 720 ? "सुप्रभात" : "नमस्ते"}, ${name}`,
    slept: (m: number) => `सोए ${clock(m).short}`, woke: (m: number) => `उठे ${clock(m).short}`, lastNight: "कल रात कब सोए", goal: "लक्ष्य", fewer: "पहले वाले समय", fix: "बदलें",
    clock: (place: string, minutes: number) => `${place} में अभी ${hiTime(minutes)} है।`, privateNote: "\"निजी\" दबाने पर टोली को सिर्फ़ यही शब्द दिखेगा।", again: (what: string) => `${what}, बदलें`,
    ofSleep: " की नींद", reasonHint: "चाहें तो पहले अपने शब्दों में लिखें, फिर एक कारण दबाएँ।",
    other: "और समय", exact: "ठीक समय", use: "यही समय", justNow: "अभी-अभी हुई",
  },
  board: {
    byAdmin: "admin ने भरा", starts: (d: string) => `${hiDay(d)} से शुरू`, soon: (d: string) => `${hiDay(d)} से भरेंगे`,
    startNote: (night: string, first: string) => `साल ${hiDay(first)} से शुरू होगा। पहली एंट्री ${hiDay(night)} की रात का सोना और ${hiDay(first)} की सुबह का उठना है, जो ${hiDay(first)} की सुबह भरेंगे।`,
    dayOf: (n: number, all: number) => `दिन ${n} / ${all}`,
    climbed: "पूरे दिन चढ़ी टोली", average: "(हर सदस्य का औसत)", lights: "रस्सी की हर रोशनी एक सदस्य है। एंट्री भरते ही जलती है।",
    wonTitle: (m: string) => `${hiMonth(m)} का पड़ाव पार!`, wonText: "टोली ने मिलकर यह चढ़ाई पूरी की।",
    filled: (all: number) => ` / ${all} ने भरा, `, full: " का पूरा दिन", notBegun: (n: number) => `, ${n} की सुबह बाकी`,
    fill: "अपनी गाँठ बाँधें", sandhyaNow: "संध्या अभी हुई", change: "बदलें",
    missed: "कल की एंट्री बाकी है", fillMissed: "अभी भरें",
    there: (day: string, minutes: number) => `वहाँ अभी ${HI_DAYS[weekdayIndex(day)]}, ${hiTime(minutes)} है। दिन शुरू होने पर भरेंगे।`,
    fullDays: (n: number) => `${n} ${n === 1 ? "पूरा" : "पूरे"} दिन`,
    slept: "सोए", woke: "उठे", sandhya: "संध्या", sleep: "नींद",
    lateReason: "देर का कारण", notYet: "अभी नहीं भरा", notFilled: "नहीं भरा",
    cheer: "शाबाश", cheerFor: (name: string) => `${name} को शाबाश`,
    gotCheers: (n: number) => `${n} ${n === 1 ? "साथी" : "साथियों"} ने शाबाश कहा`,
    shareToday: "आज का हाल WhatsApp पर भेजें", shareDay: "इस दिन का हाल WhatsApp पर भेजें",
    share: (d: string, all: number, filled: number, full: number) =>
      `रोप टीम, ${hiDay(d)}: ${all} में से ${filled} ने भरा, ${full} का पूरा दिन।${filled < all ? " बाकी साथी भी अपनी गाँठ बाँध लें।" : " पूरी टोली ने भर दिया!"}`,
    camp: (m: string) => `${hiMonth(m)} का पड़ाव`,
    legend: "भरी सुनहरी गाँठ यानी अपने सभी लक्ष्य पूरे। अधूरा घेरा यानी कुछ पूरे। लाल समय यानी वह लक्ष्य छूटा।",
  },
  report: {
    title: "टोली की रिपोर्ट", period: "अवधि", kinds: { week: "7 दिन", month: "महीना", year: "साल" }, older: "इससे पहले", newer: "इसके बाद",
    span: (a: string, b: string) => `${hiDay(a)} से ${hiDay(b)}`,
    goalsMet: "लक्ष्य पूरे", count: (n: number, all: number) => `${all} में से ${n}`, of: (n: number, all: number) => `${n} / ${all}`,
    before: (kind: "week" | "month" | "year", from: string) => (kind === "month" && from ? hiMonth(from) : "उससे पहले के 7 दिनों"),
    delta: (d: number, before: string) => (Math.abs(d) < 3 ? `${before} जैसा ही` : `${before} से ${Math.abs(d)} अंक ${d > 0 ? "ऊपर" : "नीचे"}`),
    short: (n: number, goal: number) => `${goal}% तक पहुँचने में ${n} लक्ष्य कम रहे।`, reached: (goal: number) => `${goal}% का निशाना पूरा हुआ।`,
    next: "अगला कदम", none: "इस अवधि में कोई लक्ष्य नहीं छूटा। यही तरीका जारी रखें।",
    top: (m: Miss, n: number, all: number, group: boolean) => `${group ? "टोली के कुल" : "कुल"} ${all} लक्ष्य छूटे, उनमें से ${n} ${{ sleep: "देर से सोने", wake: "देर से उठने", sandhya: "संध्या न होने", empty: "एंट्री न भरने" }[m]} के कारण।`,
    plan: {
      sleep: (m: number) => `अगर ${hiTime(m)} बज जाएँ, तो फ़ोन चार्जिंग पर रखकर बिस्तर पर जाएँ।`, wake: () => "अगर अलार्म बजे, तो फ़ोन देखने से पहले दोनों पैर ज़मीन पर रखें।",
      sandhya: () => "अगर मुँह-हाथ धो लिए, तो कुछ और करने से पहले संध्या करें।", empty: () => "अगर सुबह का पहला पानी पी लिया, तो रोप टीम खोलकर तीन बार दबाकर भर दें।",
    } as Record<Miss, (bed: number) => string>,
    goals: "लक्ष्य कैसे रहे", sleepGoal: "समय पर सोए", wakeGoal: "समय पर उठे",
    unfilled: (n: number, all: number) => `${all} में से ${n} दिन की एंट्री नहीं भरी गई। ऊपर के आँकड़े सिर्फ़ भरे दिनों के हैं।`,
    missed: (n: number, all: number) => (n === all ? `पूरे ${all}` : `${all} में से ${n}, ${all - n} छूटे`),
    tones: (good: number, low: number) => `सुनहरा: ${good}% या ज़्यादा। नीला: ${low}% से ऊपर। लाल: ${low}% से कम।`, sandhyaNote: "संध्या सिर्फ़ उनकी गिनी गई है जो संध्या करते हैं।",
    sandhyaTitle: "संध्या सुबह 9 बजे तक", sandhyaBy: (n: number, all: number) => `${all} में से ${n} सुबह 9 बजे तक हुई।`, sandhyaRed: (n: number) => `${n} बार देर से या नहीं हुई।`, sandhyaTile: (n: number) => `9 बजे तक संध्या नहीं: ${n}`,
    sandhyas: ["6:00\nसे पहले", "6:00–\n7:00", "7:00–\n8:00", "8:00–\n9:00", "9:00\nके बाद", "नहीं\nहुई"], sandhyaLegend: "लाल यानी सुबह 9 बजे तक संध्या नहीं हुई।",
    beside: "टोली के साथ तुलना", team: "टोली", sandhyaAfter: "उठने के कितनी देर बाद संध्या", nights: (n: number) => `${n} रातें दर्ज`,
    sleepTitle: "नींद", few: (n: number, need: number) => `अभी ${n} रातें दर्ज हैं। औसत के लिए कम से कम ${need} चाहिए।`,
    min: "मिनट", steady: { steady: "स्थिर", fair: "लगभग स्थिर", varies: "काफ़ी बदलता है" } as Record<Steady, string>,
    sleepDelta: (d: number) => (Math.abs(d) < 15 ? "पिछली अवधि जैसी ही" : `पिछली अवधि से ${hiDuration(Math.abs(d))} ${d > 0 ? "ज़्यादा" : "कम"}`),
    range68: "6 से 8 घंटे की रातें", inTime: "12:00 तक सोए",
    weekend: "शनि-रवि की नींद", same: "बाकी दिनों जैसी", shift: (d: number) => `${hiDuration(Math.abs(d))} ${d > 0 ? "देर से" : "जल्दी"}`, weekendBig: "सोमवार को उठना कठिन लग सकता है",
    bedtimes: "कितनी रातें कब सोए", beds: ["10:30\nसे पहले", "10:30–\n11:00", "11:00–\n11:30", "11:30–\n12:00", "12:00–\n12:30", "12:30–\n1:00", "1:00\nके बाद"], bedtimesNote: "हर खंभा आधे घंटे का है। लाल खंभे 12:00 के बाद के हैं।",
    wakeups: "कितनी सुबह कब उठे", wakes: ["5:00\nसे पहले", "5:00–\n5:30", "5:30–\n6:00", "6:00–\n6:30", "6:30–\n7:00", "7:00–\n7:30", "7:30\nके बाद"], wakeupsNote: "ऊपर का अंक बताता है कितनी सुबह।",
    weekdays: "कौन सी रात कठिन है", weekdaysNote: "प्रतिशत यानी कितनी बार लक्ष्य के समय तक सो गए। लाल यानी सबसे कठिन रात।", weekdayLine: (n: number, all: number, bed: string) => `${all} में से ${n}, औसत ${bed}`, hardest: (night: number, n: number, all: number) => `सबसे कठिन ${HI_NIGHTS[night]}: ${all} में से ${n} बार समय पर।`,
    lateTitle: "12:00 के बाद की रातें", lateCount: (n: number, all: number) => `${all} में से ${n} रातें। दर्ज किए गए कारण:`,
    after: "देर रात का अगली सुबह पर असर", afterLate: "देर से सोने के बाद", afterOther: "बाकी सुबहें",
    byMonth: "महीने दर महीने", byWeek: "हफ़्ते दर हफ़्ते", weekOf: (d: string) => `${hiDay(d)} से`, sleepLine: (d: string) => `औसत नींद ${d}`,
    members: "हर सदस्य", membersNote: "पूरे हुए लक्ष्य, फिर औसत सोना, उठना और नींद। पूरी रिपोर्ट के लिए नाम दबाएँ।",
    share: "रिपोर्ट WhatsApp पर भेजें",
    shareText: (span: string, pct: number, sleep: string, best: string) => `रोप टीम, ${span}: ${pct}% लक्ष्य पूरे।${sleep && ` औसत नींद ${sleep}।`} ${best}`,
    empty: "इस अवधि की कोई एंट्री अभी नहीं है।",
    how: "आँकड़े कैसे बनते हैं", howText: "सब कुछ सदस्यों के भरे समय से बनता है, इसलिए नींद का मतलब बिस्तर पर बिताया समय है। कम रातें हों तो वह आँकड़ा नहीं दिखता। साथ दिखने वाली दो बातों में एक दूसरे का कारण हो, यह ज़रूरी नहीं। परीक्षा के दिन किसी आँकड़े में नहीं गिने जाते।",
  },
  analysis: {
    scope: "किसका", jump: "इस पेज के हिस्से", patterns: "ढाँचे", goals: "लक्ष्य पूरे", avgSleep: "औसत नींद", sandhya: "संध्या का औसत समय",
    afterWaking: (d: string) => `उठने के ${d} बाद`,
    outside: (short: number, long: number) => (!short && !long ? "सारी रातें" : [short && `${short} कम`, long && `${long} ज़्यादा`].filter(Boolean).join(", ")),
    verdict: (min: number): string => (min < 360 ? "6 घंटे से कम है" : min > 480 ? "8 घंटे से ज़्यादा है" : Math.abs(min - 420) <= 15 ? "एकदम सही" : min < 420 ? "ठीक है, 7 घंटे बेहतर" : "ठीक है, 7 घंटे काफ़ी"),
    hours: (h: number) => `${h} घं`, clock: (min: number) => `${hm(min).h}:${String(hm(min).m).padStart(2, "0")}`,
    sleepTitle: "कितनी नींद मिली", myNights: "हर रात की नींद। हरा यानी 7 घंटे, छायादार पट्टी यानी 6 से 8 घंटे।", myMonths: "हर महीने की औसत नींद। हरा यानी 7 घंटे, छायादार पट्टी यानी 6 से 8 घंटे।",
    teamNights: "हर रात टोली की औसत नींद। हरा यानी 7 घंटे, छायादार पट्टी यानी 6 से 8 घंटे।", teamMonths: "हर महीने टोली की औसत नींद। हरा यानी 7 घंटे, छायादार पट्टी यानी 6 से 8 घंटे।",
    none: "एंट्री नहीं", split: (short: number, good: number, long: number) => `6 घंटे से कम: ${short}. 6 से 8 घंटे: ${good}. 8 घंटे से ज़्यादा: ${long}.`,
    peopleNote: "सबके औसत एक साथ। पूरा ब्योरा देखने के लिए नाम दबाएँ।", teamAverage: "टोली का औसत", peopleLegend: "संध्या के नीचे लाल अंक: कितनी सुबह 9 बजे तक नहीं हुई।",
    map: "किसने कब कितनी नींद ली", mapNote: "हर खाना एक सदस्य की नींद है। लाल कम, हरा 7 घंटे, बैंगनी ज़्यादा।",
  },
  exam: {
    open: "परीक्षा के दिन", team: "टोली के परीक्षा के दिन", teamNone: "अभी किसी ने परीक्षा के दिन नहीं रखे।",
    dates: (from: string, to: string) => `परीक्षा: ${from === to ? hiDay(from) : `${hiDay(from)} से ${hiDay(to)}`}`, ask: "परीक्षा के दिन हैं? यहाँ बताएँ", tag: "परीक्षा", rest: "परीक्षा का दिन",
    intro: "इन दिनों भरना ज़रूरी नहीं। ये दिन आपके साल से घट जाते हैं: गिनती, लगातार दिन, chart और महीने के पड़ाव में नहीं आते। आपकी परीक्षा की तारीख़ें पूरी टोली को दिखती हैं।",
    from: "पहला दिन", to: "आख़िरी दिन", morning: "तारीख सुबह की है, जिस दिन आप उठते हैं।",
    span: (night: string, last: string, n: number) => `${n} दिन: ${hiDay(night)} की रात से ${hiDay(last)} की सुबह तक`,
    closed: "कल से पहले के दिन न जोड़े जा सकते हैं, न हटाए।", over: "साल पूरा हो चुका है, अब दिन नहीं जोड़े जा सकते।",
    save: "परीक्षा के दिन सहेजें", saved: (n: number) => `${n} दिन परीक्षा के रख दिए।`, remove: "हटाएँ", removeRest: "बाकी दिन हटाएँ",
    mine: "आपके परीक्षा के दिन", none: "अभी कोई दिन नहीं रखा है।", count: (n: number) => `${n} दिन`,
    total: (off: number, all: number) => `${all} में से ${off} दिन परीक्षा के हैं। आपका साल ${all - off} दिन का है।`,
    today: "आज परीक्षा का दिन है। भरना ज़रूरी नहीं।", notCounted: "परीक्षा का दिन है, इसलिए यह किसी गिनती में नहीं आएगा।",
    header: (year: number) => `परीक्षा · आपका साल ${year} दिन का`, onExam: (n: number) => `, ${n} की परीक्षा`,
    left: (n: number, team?: boolean) => `${team ? "सबको मिलाकर " : ""}परीक्षा के ${n} दिन इन आँकड़ों में नहीं हैं।`,
  },
  note: {
    open: "आज सोने में देर होगी", title: "आज देर क्यों होगी?", hint: "चाहें तो पहले अपने शब्द लिखें, फिर कारण दबाएँ। सुबह यही कारण भरा हुआ मिलेगा।",
    sent: "टोली को बता दिया:", remove: "हटाएँ", cancel: "रहने दें", late: "देर की सूचना",
    line: (n: LateNote): string => HI_REASONS[n.category] + (n.words ? `, ${n.words}` : ""), legend: "बैंगनी यानी देर से सोने की पहले से सूचना दी है।",
  },
  camp: {
    bar: (n: number, goal: number) => `${n}%, लक्ष्य ${goal}%`,
    detail: (n: number, goal: number, each: number, ok: boolean) => `${n}% लक्ष्य पूरे, चाहिए ${goal}%. हर सदस्य ${each}% पर: ${ok ? "हाँ" : "अभी नहीं"}`,
  },
  entry: {
    soonTitle: "अभी शुरुआत नहीं हुई", overTitle: "साल पूरा हुआ", over: "365 दिन की चढ़ाई पूरी हो चुकी है। अब नई एंट्री नहीं भरी जा सकती।",
    edit: "एंट्री बदलें", tie: "गाँठ बाँधें", dayGroup: "दिन", morning: (d: string) => `${hiDay(d)} की सुबह`, missing: ", बाकी",
    goal: (min: number) => `लक्ष्य ${hiTime(min)}`,
    sleepQ: "रात को कब सोए", wakeQ: "सुबह कब उठे", sandhyaQ: "संध्या कब हुई",
    now: "अभी", notYet: "अभी नहीं", notDone: "नहीं हुई",
    earlier: "5 मिनट पहले", later: "5 मिनट बाद",
    whyLate: "12:00 के बाद सोने का कारण", privateNote: "टोली को सिर्फ़ \"निजी\" दिखेगा।",
    ownWords: "कारण अपने शब्दों में", ownWordsHint: "चाहें तो अपने शब्दों में लिखें",
    slept: "नींद", addLater: "बाद में हो जाए तो एक बार छूकर जोड़ सकते हैं।",
    saving: "बाँध रहे हैं…", saveChanges: "बदलाव सहेजें", openToday: "आज का फ़ॉर्म खोलें",
    doneFull: "गाँठ पक्की!", done: "दर्ज हो गया", doneFullText: "सारे लक्ष्य पूरे। टोली एक कदम और ऊपर।",
    doneText: (met: number, all: number) => `${all} में से ${met} ${met === 1 ? "लक्ष्य पूरा" : "लक्ष्य पूरे"}। अगली गाँठ फिर कसेंगे।`, seeBoard: "टोली को देखें",
  },
  errors: {
    offline: "जुड़ नहीं पाए। इंटरनेट जाँचकर फिर दबाएँ।",
    dayChanged: "यह फ़ॉर्म खुला रहते तारीख बदल गई है।", dayClosed: "सिर्फ़ आज और कल की एंट्री भरी या बदली जा सकती है।",
    sleepRange: "सोने का समय शाम 6 से दोपहर 12 के बीच होना चाहिए", sleepEmpty: "सोने का समय भरें",
    wakeEmpty: "उठने का समय भरें", wakeRange: "उठने का समय शाम 6 से पहले का होना चाहिए", future: (now: number) => `यह समय अभी आया नहीं है। आपके यहाँ अभी ${hiTime(now)} बजे हैं।`,
    wakeBeforeSleep: "उठने का समय सोने के बाद का होना चाहिए", tooLong: "नींद 16 घंटे से ज़्यादा आ रही है, समय जाँच लें",
    sandhyaEmpty: "संध्या का समय भरें", sandhyaBeforeWake: (min: number) => `संध्या उठने (${hiTime(min)}) के बाद की होनी चाहिए`, sandhyaPick: "संध्या हुई या नहीं, चुनें",
    noteClosed: "यह सूचना अभी नहीं दी जा सकती। पेज फिर खोलें।", reasonPick: "देर का कारण चुनें", reasonWrite: "कारण अपने शब्दों में लिखें", reasonLong: "कारण 200 अक्षरों से छोटा रखें",
    targetSleep: "सोने का लक्ष्य शाम 7 से रात 2 के बीच रखें", targetWake: "उठने का लक्ष्य रात 3 से सुबह 10 के बीच रखें",
    pwShort: "पासवर्ड कम से कम 8 अक्षर का रखें", pwLong: "पासवर्ड बहुत लंबा है", pwDiffer: "दोनों पासवर्ड एक जैसे नहीं हैं",
    name: "नाम भरें (60 अक्षर तक)", username: "यूज़रनेम में 3 से 30 छोटे अंग्रेज़ी अक्षर या अंक रखें, जैसे divyang", usernameTaken: "यह यूज़रनेम पहले से है, दूसरा चुनें",
    login: "यूज़रनेम या पासवर्ड सही नहीं है", locked: "कई बार गलत पासवर्ड डाला गया है। 15 मिनट बाद फिर कोशिश करें।",
    setupToken: "सेटअप टोकन सही नहीं है", inviteExpired: "यह लिंक अब मान्य नहीं है। एडमिन से नया लिंक माँगें।",
    lastAdmin: "कम से कम एक सक्रिय एडमिन ज़रूरी है", unknown: "यह काम पहचाना नहीं गया", zone: "सूची से एक जगह चुनें",
    confirmFirst: "पहले पुष्टि का निशान लगाएँ",
    examDates: "दोनों तारीखें चुनें", examOrder: "आख़िरी दिन पहले दिन से पहले का नहीं हो सकता", examPast: "कल से पहले के दिन नहीं बदले जा सकते", examLate: "तारीख 1 जनवरी 2028 तक की रखें", examClosed: "साल पूरा हो चुका है",
  },
  install: {
    add: "होम स्क्रीन पर जोड़ें",
    android: "Chrome में ऊपर ⋮ menu दबाएँ, फिर \"Add to Home screen\" या \"Install app\" चुनें। WhatsApp के अंदर खुला हो तो पहले Chrome में खोलें।",
    ios: "Safari में Share दबाएँ (नए iPhone में यह ••• के अंदर है), फिर \"Add to Home Screen\", फिर Add। WhatsApp के अंदर खुला हो तो पहले Safari में खोलें। Icon से पहली बार खोलने पर एक बार sign in करना पड़ सकता है।",
  },
  fill: {
    open: "एंट्री भरें या बदलें", title: (name: string) => `${name} की एंट्री`, day: "तारीख़", show: "यह दिन खोलें", save: "एंट्री सहेजें", back: "Admin पर लौटें",
    own: "इस दिन की एंट्री सदस्य ने खुद भरी है।", already: "इस दिन की एंट्री admin ने भरी या बदली है।", none: "इस दिन की कोई एंट्री नहीं है।",
    marked: "आप जो भरेंगे या बदलेंगे, उस पर टोली को \"admin ने भरा\" दिखेगा।",
    saved: (name: string, d: string) => `${name} की ${hiDay(d)} की एंट्री सहेज ली गई।`,
    clock: (name: string, zone: string) => `समय ${name} की जगह (${zone}) का भरें।`,
    before: (name: string) => `इस दिन तक ${name} टोली से नहीं जुड़े थे। एंट्री सहेजने पर वे इसी दिन से गिने जाएँगे।`,
    soon: (first: string) => `भरना ${hiDay(first)} से शुरू होगा।`, exam: "यह उनका परीक्षा का दिन है, इसलिए गिना नहीं जाता।",
    future: (_now: number) => "उनकी जगह पर यह समय अभी आया नहीं है।",
  },
  gate: {
    username: "यूज़रनेम", password: "पासवर्ड", signIn: "अंदर आएँ", forgot: "पासवर्ड भूल गए? एडमिन से नया लिंक माँगें।",
    newPassword: "नया पासवर्ड", min8: "कम से कम 8 अक्षर", repeat: "पासवर्ड दोबारा",
    hello: (name: string) => `नमस्ते ${name}`, welcome: "टोली में आपका स्वागत है", choosePassword: "नया पासवर्ड चुनें",
    join: "रस्सी से जुड़ें", change: "पासवर्ड बदलें", yourUsername: "आपका यूज़रनेम",
    badLink: "लिंक मान्य नहीं है", badLinkLead: "यह पुराना है या इस्तेमाल हो चुका है", askLink: "Password बना चुके हैं तो अंदर आएँ। नहीं बनाया है तो एडमिन से नया लिंक माँगें।",
    ready: "आपका account बन चुका है", readyHint: "नया लिंक नहीं चाहिए। अपना password डालकर अंदर आएँ।",
    setupTitle: "पहला एडमिन", setupLead: "यह पेज सिर्फ़ शुरुआत के लिए है", setupToken: "सेटअप टोकन", makeAdmin: "एडमिन बनाएँ",
    name: "नाम", usernameHint: "छोटे अंग्रेज़ी अक्षर, जैसे divyang",
  },
  targets: {
    sleep: "सोने का लक्ष्य", wake: "उठने का लक्ष्य", gives: "इससे", hours: "की नींद मिलेगी।",
    good: "यह 6 से 8 घंटे के बीच है। 7 घंटे सबसे अच्छे माने हैं।",
    better: (wake: number, bed: number) => `7 घंटे सबसे अच्छे माने हैं। ${hiTime(wake)} पर उठना हो तो ${hiTime(bed)} पर सोने का लक्ष्य रखें।`,
    save: "लक्ष्य सहेजें", saved: "लक्ष्य बदल गया। यह आगे की नई एंट्री पर लागू होगा।",
  },
  me: {
    title: "मेरी चढ़ाई", run: (n: number): string => (n === 1 ? "पूरा दिन लगातार" : "पूरे दिन लगातार"), best: (n: number) => `सबसे लंबा सिलसिला ${n}`, empty: "इस महीने की कोई एंट्री अभी नहीं है।",
    avgSleep: "औसत नींद", fullDays: "पूरे दिन", ofEntries: (n: number) => `/ ${n} एंट्री`, avgBed: "सोने का औसत समय", avgWake: "उठने का औसत समय", late: "12:00 के बाद सोए", days: "दिन",
    table: "हर दिन का ब्योरा", day: "दिन", goals: "लक्ष्य",
    year: "पूरा साल", dayText: (d: string, met: number, all: number) => `${hiDay(d)}: ${all} में से ${met} ${met === 1 ? "लक्ष्य पूरा" : "लक्ष्य पूरे"}`, settings: "मेरे लक्ष्य और सेटिंग",
  },
  chart: {
    title: "कब सोए, कब उठे", night: (a: number, b: number, slept: number) => `${hiTime(a)} से ${hiTime(b)}, ${hiDuration(slept)}`,
    label: "हर रात की नींद. पूरे आँकड़े नीचे की तालिका में हैं.", limit: "बिंदुदार रेखा रात 12:00 है।",
  },
  year: {
    title: "साल का सफ़र", day: (d: string, all: number, filled: number, full: number) => `${hiDay(d)}: ${all} में से ${filled} ने भरा, ${full} का पूरा दिन`,
    see: "देखें", legend: "जितना सुनहरा, उतने ज़्यादा लोगों का पूरा दिन।", camps: "12 पड़ाव",
    rule: (goal: number, each: number) => `महीने में टोली के ${goal}% लक्ष्य पूरे हों और हर सदस्य कम से कम ${each}% पर हो, तो पड़ाव पार और जश्न।`,
    running: "चल रहा है", reached: "पड़ाव पार", missed: "इस बार रह गया",
  },
  profile: {
    zone: "आप कहाँ रहते हैं", zoneNote: "आपका दिन और समय इसी जगह की घड़ी से चलता है। यात्रा पर जाएँ तो यहाँ बदल लें।", zoneSave: "जगह सहेजें", zoneSaved: "जगह बदल गई।",
    sandhya: (required: boolean) => `${required ? "आपकी दिनचर्या में संध्या है।" : "आपके लिए संध्या नहीं है।"} इसे एडमिन बदल सकते हैं।`,
    installTitle: "फ़ोन पर ऐप की तरह रखें",
    signOut: "इस फ़ोन से बाहर निकलें",
  },
  admin: {
    newMember: "नया सदस्य", zone: "कहाँ रहते हैं", setZone: "जगह बदलें", rename: "नाम बदलें", nameOf: (name: string) => `${name} का नाम`, renamed: (name: string) => `नाम अब ${name} है।`, usernameHint: "छोटे अंग्रेज़ी अक्षर, जैसे ramesh", required: "संध्या", optional: "बिना संध्या", add: "जोड़ें और लिंक बनाएँ",
    members: (n: number) => `सदस्य (${n})`, data: "डेटा", csv: "सारा डेटा CSV में लें", backup: "महीने में एक बार यह फ़ाइल सँभाल कर रखें। यही आपका बैकअप है।",
    trialNote: (first: string) => `${hiDay(first)} 2027 से पहले की एंट्री app में किसी को नहीं दिखतीं और किसी गिनती में नहीं आतीं। चाहें तो पहले CSV उतार लें, फिर हमेशा के लिए मिटा दें।`,
    deleteTrial: (n: number) => `पुरानी ${n} एंट्री हमेशा के लिए मिटाएँ`, deleteSure: "ये एंट्री अब किसी को नहीं दिखतीं। मिटाने के बाद वापस नहीं आएँगी।", trialDeleted: "पुरानी एंट्री मिट गईं।",
    linkNote: (name: string) => `${name} का निजी लिंक. यह 7 दिन और एक ही बार चलेगा, इसलिए ग्रुप में नहीं, सीधे उन्हें भेजें।`, privateLink: "निजी लिंक",
    linkMessage: (name: string, link: string) => `नमस्ते ${name}, रोप टीम से जुड़ने का आपका लिंक: ${link}`,
    whatsapp: "WhatsApp पर भेजें", copy: "कॉपी करें", copied: "कॉपी हो गया", change: "बदलें",
    sandhya: (required: boolean): string => (required ? "संध्या" : "बिना संध्या"), off: "बंद", notJoined: "अभी जुड़े नहीं",
    resetLink: "पासवर्ड बदलने का लिंक", newLink: "नया लिंक", makeOptional: "बिना संध्या करें", makeRequired: "संध्या जोड़ें",
    dropAdmin: "एडमिन से हटाएँ", makeAdmin: "एडमिन बनाएँ", deactivate: "सदस्य बंद करें", activate: "फिर चालू करें", onlyAdmin: "सिर्फ़ एडमिन के लिए",
  },
  page: { missing: "यह पेज नहीं मिला", back: "टोली पर लौटें", broken: "कुछ गड़बड़ हुई", safe: "आपकी पिछली सहेजी हुई एंट्री सुरक्षित हैं।", retry: "फिर कोशिश करें" },
};

export type Dict = typeof hi;

const enTime = (min: number) => { const { h, short } = clock(min); return `${short} ${h < 12 ? "AM" : "PM"}`; };
const enDuration = (min: number) => { const { h, m } = hm(min); return !h ? `${m} min` : m ? `${h}h ${m}m` : plural(h, "hour"); };
const enMonth = (s: string) => EN_MONTHS[monthIndex(s)]!;
const enDay = (d: string) => `${Number(d.slice(8))} ${enMonth(d)}`;

const en: Dict = {
  app: "Rope Team", tagline: "One rope, one summit, 365 days", motto: "One rope, one summit",
  time: enTime, duration: enDuration, month: enMonth, day: enDay,
  monthShort: (s) => enMonth(s).slice(0, 3),
  weekday: (d) => EN_DAYS[weekdayIndex(d)]!,
  reasons: EN_REASONS,
  today: "Today", yesterday: "Yesterday", prevDay: "Previous day", nextDay: "Next day", prevMonth: "Previous month", nextMonth: "Next month",
  no: "No", wait: "Please wait…", loading: "Loading", language: "Language",
  nights: EN_NIGHTS, zones: EN_ZONES as Record<string, string>,
  nav: { label: "Main", board: "Team", report: "Analysis", year: "Journey", me: "Me", settings: "Settings", admin: "Admin" },
  ask: {
    label: "Today's entry", hello: (name, minutes) => `${minutes < 720 ? "Good morning" : "Hello"}, ${name}`,
    slept: (m) => `Slept ${clock(m).short}`, woke: (m) => `Woke ${clock(m).short}`, lastNight: "When did you fall asleep last night?", goal: "your goal", fewer: "Back to the usual times", fix: "Change",
    clock: (place, minutes) => `It is now ${enTime(minutes)} in ${place}.`, privateNote: "If you tap Private, the team sees only that word.", again: (what) => `${what}, change`,
    ofSleep: " of sleep", reasonHint: "Add your own words first if you like, then tap a reason.",
    other: "Other time", exact: "Exact time", use: "Use this time", justNow: "Done just now",
  },
  board: {
    byAdmin: "Filled by admin", starts: (d) => `Starts ${enDay(d)}`, soon: (d) => `Fills in from ${enDay(d)}`,
    startNote: (night, first) => `The year starts on ${enDay(first)}. The first entry is when you fell asleep on the night of ${enDay(night)} and when you woke on ${enDay(first)}, filled in that morning.`,
    dayOf: (n, all) => `Day ${n} of ${all}`,
    climbed: "full days climbed", average: "(average per member)", lights: "Each light is a member, lit once their entry is in.",
    wonTitle: (m) => `${enMonth(m)} camp reached!`, wonText: "The team made this climb together.",
    filled: (all) => ` of ${all} filled in, `, full: " with a full day", notBegun: (n) => `, ${n} still before morning`,
    fill: "Tie your knot", sandhyaNow: "Sandhya done just now", change: "Change",
    missed: "Yesterday is not filled in", fillMissed: "Fill it in",
    there: (day, minutes) => `It is still ${EN_DAYS[weekdayIndex(day)]}, ${enTime(minutes)} there. They fill in when the day begins.`,
    fullDays: (n) => plural(n, "full day"),
    slept: "Slept", woke: "Woke", sandhya: "Sandhya", sleep: "Sleep",
    lateReason: "Why late", notYet: "Not filled in yet", notFilled: "Not filled in",
    cheer: "Well done", cheerFor: (name) => `Well done, ${name}`,
    gotCheers: (n) => `${n} ${n === 1 ? "teammate says" : "teammates say"} well done`,
    shareToday: "Share today on WhatsApp", shareDay: "Share this day on WhatsApp",
    share: (d, all, filled, full) => `Rope Team, ${enDay(d)}: ${filled} of ${all} filled in, ${full} with a full day.${filled < all ? " Everyone else, tie your knot too." : " The whole team is in!"}`,
    camp: (m) => `${enMonth(m)} camp`,
    legend: "A solid gold knot means every goal was met. A part ring means some were. A red time missed that goal.",
  },
  report: {
    title: "Team report", period: "Period", kinds: { week: "7 days", month: "Month", year: "Year" }, older: "Earlier", newer: "Later",
    span: (a, b) => `${enDay(a)} to ${enDay(b)}`,
    goalsMet: "of goals met", count: (n, all) => `${n} of ${all}`, of: (n, all) => `${n} of ${all}`,
    before: (kind, from) => (kind === "month" && from ? `in ${enMonth(from)}` : "in the 7 days before"),
    delta: (d, before) => (Math.abs(d) < 3 ? `about the same as ${before}` : `${Math.abs(d)} points ${d > 0 ? "higher" : "lower"} than ${before}`),
    short: (n, goal) => `${plural(n, "more goal")} would have reached ${goal}%.`, reached: (goal) => `The ${goal}% mark is reached.`,
    next: "Next step", none: "No goal was missed in this period. Keep the same plan.",
    top: (m, n, all, group) => `${n} of ${group ? "the team's " : ""}${plural(all, "missed goal")} came from ${{ sleep: "bedtime", wake: "the wake-up time", sandhya: "Sandhya", empty: "days not filled in" }[m]}.`,
    plan: {
      sleep: (m) => `If it is ${enTime(m)}, then put the phone on its charger and go to bed.`, wake: () => "If the alarm rings, then put both feet on the floor before looking at the phone.",
      sandhya: () => "If you have washed your face, then do Sandhya before anything else.", empty: () => "If you have had your first glass of water, then open Rope Team and tap three times.",
    },
    goals: "How the goals went", sleepGoal: "Asleep on time", wakeGoal: "Awake on time",
    unfilled: (n, all) => `${n} of ${plural(all, "day")} not filled in. The numbers above are from filled days only.`,
    missed: (n, all) => (n === all ? `all ${all}` : `${n} of ${all}, ${all - n} missed`),
    tones: (good, low) => `Gold: ${good}% or more. Blue: above ${low}%. Red: below ${low}%.`, sandhyaNote: "Sandhya counts only those who have it as a goal.",
    sandhyaTitle: "Sandhya by 9:00 AM", sandhyaBy: (n, all) => `${n} of ${plural(all, "morning")} by 9:00.`, sandhyaRed: (n) => `${n} late or not done.`, sandhyaTile: (n) => `No Sandhya by 9:00: ${n}`,
    sandhyas: ["before\n6:00", "6:00–\n7:00", "7:00–\n8:00", "8:00–\n9:00", "after\n9:00", "not\ndone"], sandhyaLegend: "Red means Sandhya was not done by 9:00 AM.",
    beside: "Compared with the team", team: "Team", sandhyaAfter: "From waking to Sandhya", nights: (n) => `${plural(n, "night")} so far`,
    sleepTitle: "Sleep", few: (n, need) => `${plural(n, "night")} so far. An average needs at least ${need}.`,
    min: "min", steady: { steady: "Steady", fair: "Fairly steady", varies: "Varies a lot" },
    sleepDelta: (d) => (Math.abs(d) < 15 ? "about the same as before" : `${enDuration(Math.abs(d))} ${d > 0 ? "more" : "less"} than before`),
    range68: "Nights of 6 to 8 hours", inTime: "Asleep by midnight",
    weekend: "Weekend sleep", same: "Same as other days", shift: (d) => `${enDuration(Math.abs(d))} ${d > 0 ? "later" : "earlier"}`, weekendBig: "Monday mornings may feel harder",
    bedtimes: "Bedtimes, by number of nights", beds: ["before\n10:30", "10:30–\n11:00", "11:00–\n11:30", "11:30–\n12:00", "12:00–\n12:30", "12:30–\n1:00", "after\n1:00"], bedtimesNote: "Each column is half an hour. Red columns are after midnight.",
    wakeups: "Wake-ups, by number of mornings", wakes: ["before\n5:00", "5:00–\n5:30", "5:30–\n6:00", "6:00–\n6:30", "6:30–\n7:00", "7:00–\n7:30", "after\n7:30"], wakeupsNote: "The number on top is how many mornings.",
    weekdays: "Which nights are harder", weekdaysNote: "The percentage is how often people were asleep by their goal. Red is the hardest night.", weekdayLine: (n, all, bed) => `${n} of ${all}, average ${bed}`, hardest: (night, n, all) => `${EN_NIGHTS[night]} is the hardest: on time ${n} of ${all} times.`,
    lateTitle: "Nights after midnight", lateCount: (n, all) => `${n} of ${plural(all, "night")}. Reasons given:`,
    after: "The morning after", afterLate: "After a late night", afterOther: "Other mornings",
    byMonth: "Month by month", byWeek: "Week by week", weekOf: (d) => `From ${enDay(d)}`, sleepLine: (d) => `average sleep ${d}`,
    members: "Every member", membersNote: "Goals met, then average bedtime, wake-up and sleep. Tap a name for the full report.",
    share: "Share this report on WhatsApp",
    shareText: (span, pct, sleep, best) => `Rope Team, ${span}: ${pct}% of goals met.${sleep && ` Average sleep ${sleep}.`} ${best}`,
    empty: "No entries in this period yet.",
    how: "How these numbers are made", howText: "Everything comes from the times members enter, so sleep means time in bed. A number is hidden when there are too few nights behind it. Two things seen together do not prove that one causes the other. Exam days are left out of every number.",
  },
  analysis: {
    scope: "Whose numbers", jump: "Parts of this page", patterns: "Patterns", goals: "Goals met", avgSleep: "average sleep", sandhya: "Average Sandhya",
    afterWaking: (d) => `${d} after waking`,
    outside: (short, long) => (!short && !long ? "every night" : [short && `${short} shorter`, long && `${long} longer`].filter(Boolean).join(", ")),
    verdict: (min) => (min < 360 ? "less than 6 hours" : min > 480 ? "more than 8 hours" : Math.abs(min - 420) <= 15 ? "just right" : min < 420 ? "fine, 7 hours is better" : "fine, 7 hours is enough"),
    hours: (h) => `${h}h`, clock: (min) => `${hm(min).h}:${String(hm(min).m).padStart(2, "0")}`,
    sleepTitle: "How much sleep", myNights: "Sleep on each night. Green is 7 hours, the shaded band is 6 to 8.", myMonths: "Average sleep in each month. Green is 7 hours, the shaded band is 6 to 8.",
    teamNights: "The team's average sleep on each night. Green is 7 hours, the shaded band is 6 to 8.", teamMonths: "The team's average sleep in each month. Green is 7 hours, the shaded band is 6 to 8.",
    none: "no entry", split: (short, good, long) => `Under 6 hours: ${short}. 6 to 8 hours: ${good}. Over 8 hours: ${long}.`,
    peopleNote: "Everyone's averages side by side. Tap a name for all the details.", teamAverage: "Team average", peopleLegend: "Red number under Sandhya: mornings without it by 9:00.",
    map: "Who slept how much, and when", mapNote: "Each box is one member's sleep. Red is short, green is 7 hours, violet is long.",
  },
  exam: {
    open: "Exam days", team: "The team's exam days", teamNone: "Nobody has set exam days yet.",
    dates: (from, to) => `Exam: ${from === to ? enDay(from) : `${enDay(from)} to ${enDay(to)}`}`, ask: "Exams? Set those days aside here", tag: "Exam", rest: "Exam day",
    intro: "Nothing needs filling on these days. They are taken out of your year: no count, run of days, chart or monthly camp includes them. The whole team sees your exam dates.",
    from: "First day", to: "Last day", morning: "A date means the morning you wake up.",
    span: (night, last, n) => `${plural(n, "day")}: from the night of ${enDay(night)} to the morning of ${enDay(last)}`,
    closed: "Days before yesterday cannot be added or taken back.", over: "The year is over, so no more days can be set aside.",
    save: "Save exam days", saved: (n) => `${plural(n, "day")} set aside for exams.`, remove: "Take back", removeRest: "Take back the remaining days",
    mine: "Your exam days", none: "No days set aside yet.", count: (n) => plural(n, "day"),
    total: (off, all) => `${off} of ${all} days are exam days. Your year has ${all - off} days.`,
    today: "Today is an exam day. Nothing needs filling.", notCounted: "This is an exam day, so it will not be counted.",
    header: (year) => `Exam · your year has ${year} days`, onExam: (n) => `, ${n} on exam`,
    left: (n, team) => `${plural(n, "exam day is", "exam days are")} not in these numbers${team ? ", all members together" : ""}.`,
  },
  note: {
    open: "I will sleep late tonight", title: "Why late tonight?", hint: "Add your own words first if you like, then tap a reason. It will be filled in for you in the morning.",
    sent: "The team can see:", remove: "Take back", cancel: "Never mind", late: "Late night",
    line: (n) => EN_REASONS[n.category] + (n.words ? `, ${n.words}` : ""), legend: "Purple: told the team beforehand that the night would be late.",
  },
  camp: {
    bar: (n, goal) => `${n}%, goal ${goal}%`,
    detail: (n, goal, each, ok) => `${n}% of goals met, ${goal}% needed. Every member at ${each}%: ${ok ? "yes" : "not yet"}`,
  },
  entry: {
    soonTitle: "The year has not started yet", overTitle: "The year is complete", over: "The 365-day climb is over, so new entries are closed.",
    edit: "Change entry", tie: "Tie your knot", dayGroup: "Day", morning: enDay, missing: ", missing",
    goal: (min) => `goal ${enTime(min)}`,
    sleepQ: "When did you fall asleep?", wakeQ: "When did you wake up?", sandhyaQ: "When was Sandhya?",
    now: "Now", notYet: "Not yet", notDone: "Not done",
    earlier: "5 minutes earlier", later: "5 minutes later",
    whyLate: "Why asleep after midnight?", privateNote: "The team will only see \"Private\".",
    ownWords: "Reason in your own words", ownWordsHint: "Add your own words if you like",
    slept: "Sleep", addLater: "If you do it later, you can add it with one tap.",
    saving: "Tying…", saveChanges: "Save changes", openToday: "Open today's form",
    doneFull: "Knot tied!", done: "Saved", doneFullText: "Every goal met. The team is one step higher.",
    doneText: (met, all) => `${met} of ${all} goals met. We tie the next knot tighter.`, seeBoard: "See the team",
  },
  errors: {
    offline: "Could not connect. Check your internet and press again.",
    dayChanged: "The date changed while this form was open.", dayClosed: "Only today's and yesterday's entries can be filled in or changed.",
    sleepRange: "The time you fell asleep must be between 6 PM and 12 noon", sleepEmpty: "Enter when you fell asleep",
    wakeEmpty: "Enter when you woke up", wakeRange: "The wake-up time must be before 6 PM", future: (now) => `This time has not come yet. It is ${enTime(now)} where you are.`,
    wakeBeforeSleep: "You must wake up after falling asleep", tooLong: "That is more than 16 hours of sleep, please check the times",
    sandhyaEmpty: "Enter the Sandhya time", sandhyaBeforeWake: (min) => `Sandhya must be after waking up (${enTime(min)})`, sandhyaPick: "Choose whether Sandhya was done",
    noteClosed: "This cannot be sent right now. Open the page again.", reasonPick: "Choose why it was late", reasonWrite: "Write the reason in your own words", reasonLong: "Keep the reason under 200 characters",
    targetSleep: "Set the sleep goal between 7 PM and 2 AM", targetWake: "Set the wake-up goal between 3 AM and 10 AM",
    pwShort: "Use at least 8 characters for the password", pwLong: "The password is too long", pwDiffer: "The two passwords do not match",
    name: "Enter a name (up to 60 characters)", username: "Use 3 to 30 small letters or digits for the username, like divyang", usernameTaken: "This username is taken, choose another",
    login: "The username or password is not right", locked: "Too many wrong passwords. Try again in 15 minutes.",
    setupToken: "The setup token is not right", inviteExpired: "This link no longer works. Ask the admin for a new one.",
    lastAdmin: "At least one active admin is needed", unknown: "This action was not recognised", zone: "Choose a place from the list",
    confirmFirst: "Tick the box to confirm first",
    examDates: "Choose both dates", examOrder: "The last day cannot be before the first", examPast: "Days before yesterday cannot be changed", examLate: "Keep the dates up to 1 January 2028", examClosed: "The year is over",
  },
  install: {
    add: "Add to Home screen",
    android: "In Chrome, tap the ⋮ menu at the top, then \"Add to Home screen\" or \"Install app\". If this opened inside WhatsApp, open it in Chrome first.",
    ios: "In Safari, tap Share (on newer iPhones it is under •••), then \"Add to Home Screen\", then Add. If this opened inside WhatsApp, open it in Safari first. The first time you open the icon, you may need to sign in once.",
  },
  fill: {
    open: "Fill or change entries", title: (name) => `Entries: ${name}`, day: "Date", show: "Open this day", save: "Save the entry", back: "Back to Admin",
    own: "The member filled this day.", already: "An admin filled or changed this day.", none: "There is no entry for this day.",
    marked: "What you fill or change is shown to the team as \"Filled by admin\".",
    saved: (name, d) => `Saved ${name}'s entry for ${enDay(d)}.`,
    clock: (name, zone) => `Use the time where ${name} lives (${zone}).`,
    before: (name) => `${name} had not joined by this day. Saving counts them in the team from this day.`,
    soon: (first) => `Filling starts on ${enDay(first)}.`, exam: "This is an exam day for them, so it is not counted.",
    future: () => "That time has not come yet where they live.",
  },
  gate: {
    username: "Username", password: "Password", signIn: "Sign in", forgot: "Forgot your password? Ask the admin for a new link.",
    newPassword: "New password", min8: "At least 8 characters", repeat: "Password again",
    hello: (name) => `Hello ${name}`, welcome: "Welcome to the team", choosePassword: "Choose a new password",
    join: "Join the rope", change: "Change password", yourUsername: "Your username",
    badLink: "This link does not work", badLinkLead: "It is old or has already been used", askLink: "If you have made a password, sign in. If not, ask the admin for a new link.",
    ready: "Your account is already set up", readyHint: "No new link is needed. Sign in with your password.",
    setupTitle: "First admin", setupLead: "This page is only for getting started", setupToken: "Setup token", makeAdmin: "Create admin",
    name: "Name", usernameHint: "Small letters, like divyang",
  },
  targets: {
    sleep: "Sleep goal", wake: "Wake-up goal", gives: "This gives you", hours: "of sleep.",
    good: "That is between 6 and 8 hours. 7 is the team's ideal.",
    better: (wake, bed) => `7 hours is the team's ideal. To wake up at ${enTime(wake)}, aim to be asleep by ${enTime(bed)}.`,
    save: "Save goals", saved: "Goals changed. They apply to new entries from now on.",
  },
  me: {
    title: "My climb", run: (n) => (n === 1 ? "full day in a row" : "full days in a row"), best: (n) => `Longest run ${n}`, empty: "No entries this month yet.",
    avgSleep: "Average sleep", fullDays: "Full days", ofEntries: (n) => `of ${plural(n, "entry", "entries")}`, avgBed: "Average bedtime", avgWake: "Average wake-up", late: "Asleep after midnight", days: "days",
    table: "Every day", day: "Day", goals: "Goals",
    year: "The whole year", dayText: (d, met, all) => `${enDay(d)}: ${met} of ${all} goals met`, settings: "My goals and settings",
  },
  chart: {
    title: "Asleep and awake", night: (a, b, slept) => `${enTime(a)} to ${enTime(b)}, ${enDuration(slept)}`,
    label: "Sleep for every night. The table below has all the numbers.", limit: "The dotted line is midnight.",
  },
  year: {
    title: "The year's journey", day: (d, all, filled, full) => `${enDay(d)}: ${filled} of ${all} filled in, ${full} with a full day`,
    see: "View", legend: "The more golden, the more people had a full day.", camps: "12 camps",
    rule: (goal, each) => `When the team meets ${goal}% of its goals in a month and every member reaches at least ${each}%, the camp is reached and we celebrate.`,
    running: "In progress", reached: "Camp reached", missed: "Missed this time",
  },
  profile: {
    zone: "Where you live", zoneNote: "Your day and times follow the clock of this place. If you travel, change it here.", zoneSave: "Save place", zoneSaved: "Place changed.",
    sandhya: (required) => `${required ? "Sandhya is part of your day." : "You have no Sandhya."} The admin can change this.`,
    installTitle: "Keep it on your phone like an app",
    signOut: "Sign out on this phone",
  },
  admin: {
    newMember: "New member", zone: "Where they live", setZone: "Change place", rename: "Change name", nameOf: (name: string) => `Name of ${name}`, renamed: (name: string) => `The name is now ${name}.`, usernameHint: "Small letters, like ramesh", required: "Sandhya", optional: "No Sandhya", add: "Add and create link",
    members: (n) => `Members (${n})`, data: "Data", csv: "Download all data as CSV", backup: "Save this file once a month. It is your backup.",
    trialNote: (first) => `Entries from before ${enDay(first)} 2027 are not shown to anyone in the app and are not counted. Download the CSV first if you want a copy, then delete them for good.`,
    deleteTrial: (n) => `Delete ${plural(n, "old entry", "old entries")} for good`, deleteSure: "Nobody can see these entries any more. Once deleted, they cannot come back.", trialDeleted: "The old entries are deleted.",
    linkNote: (name) => `Private link for ${name}. It works once, for 7 days, so send it to them directly and not in the group.`, privateLink: "Private link",
    linkMessage: (name, link) => `Hello ${name}, here is your link to join Rope Team: ${link}`,
    whatsapp: "Send on WhatsApp", copy: "Copy", copied: "Copied", change: "Change",
    sandhya: (required) => (required ? "Sandhya" : "No Sandhya"), off: "Deactivated", notJoined: "Has not joined yet",
    resetLink: "Password reset link", newLink: "New link", makeOptional: "Set No Sandhya", makeRequired: "Set Sandhya",
    dropAdmin: "Remove as admin", makeAdmin: "Make admin", deactivate: "Deactivate", activate: "Activate again", onlyAdmin: "Admins only",
  },
  page: { missing: "Page not found", back: "Back to the team", broken: "Something went wrong", safe: "The entries you saved before are safe.", retry: "Try again" },
};

const DICTS: Record<Lang, Dict> = { hi, en };
export const dict = (lang: Lang): Dict => DICTS[lang];
