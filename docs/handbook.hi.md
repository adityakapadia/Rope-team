# रोप टीम: पूरी पुस्तिका

छोटा परिचय [README](../README.md) में है। यहाँ हर नियम, उसकी जगह और रखरखाव की पूरी बात है।

15-20 लोगों की टोली का 365 दिन का habit tracker: सोने का समय, उठने का समय और संध्या। हर सदस्य सबकी entry देखता है।

## नियम (कहाँ बदलें)

| नियम | फ़ाइल |
|---|---|
| साल 2 जनवरी 2027 से 365 दिन (1 जनवरी 2028 तक)। पहली एंट्री 1 की रात और 2 की सुबह की है। उससे पहले का data कहीं नहीं दिखता; admin उसे हमेशा के लिए मिटा सकते हैं | `src/lib/season.ts` |
| App खुलते ही आज के तीन सवाल आते हैं (रात 3 बजे के बाद)। भरने के बाद ही टोली, report और बाकी page खुलते हैं (`src/lib/morning.ts`)। Button वाले समय: सोना 12:00 से 11:15, उठना 6:00 से 7:30, साथ में "और समय" | `src/lib/rules.ts` |
| 12:00 के बाद सोने पर कारण ज़रूरी। "निजी" चुनने पर लिखा हुआ text save नहीं होता | `src/lib/rules.ts` |
| Entry उस तारीख की है जिस सुबह उठे। सिर्फ़ आज और कल की entry बदल सकती है | `src/lib/season.ts` |
| परीक्षा के दिन सदस्य खुद चुनता है (कल से साल के अंत तक)। उस सदस्य के लिए वे दिन किसी गिनती में नहीं: लक्ष्य, औसत, chart, लगातार दिन, पड़ाव। भरना वैकल्पिक है; भरी एंट्री दिखती है, गिनी नहीं जाती | `ON_ROPE` in `src/lib/store.ts`, `src/lib/exam.ts` |
| Admin किसी भी सदस्य का, साल का आज तक का कोई भी दिन भर या बदल सकता है (Admin, सदस्य, "एंट्री भरें या बदलें")। उस entry पर "admin ने भरा" दिखता है, पुरानी value `entry_edits` table में रहती है। उस दिन के लक्ष्य वही रहते हैं, घड़ी सदस्य की जगह की | `saveEntryAsAdmin`, `goalsOn` in `src/lib/store.ts` |
| Admin किसी भी सदस्य का नाम बदल सकता है (Admin, सदस्य, "बदलें")। पुरानी entry पर भी नया नाम दिखता है; यूज़रनेम, password और sign in वही रहते हैं | `renameMember` in `src/app/actions.ts` |
| हर सदस्य की परीक्षा की तारीख़ें पूरी टोली को दिखती हैं (टोली का page और "परीक्षा के दिन") | `teamExams` in `src/lib/store.ts` |
| मासिक पड़ाव: टोली के 95% लक्ष्य और हर सदस्य 60% पर। न भरा दिन शून्य गिना जाता है | `src/lib/insights.ts` |
| सोने के लक्ष्य से 3 घंटे पहले से रात 3 बजे तक सदस्य बता सकता है कि आज देर होगी। Board पर नाम बैंगनी होता है, और सुबह वही कारण भरा मिलता है। इससे लक्ष्य नहीं बदलता | `NOTE_AHEAD` in `src/lib/rules.ts` |
| Report में सुबह 9 बजे तक न हुई संध्या लाल। संध्या का लक्ष्य फिर भी "हुई या नहीं" से गिना जाता है | `SANDHYA_BY` in `src/lib/rules.ts` |
| हर सदस्य का दिन उसकी अपनी जगह की घड़ी से चलता है। जगह admin चुनता है, सदस्य सेटिंग में बदल सकता है। नई जगह जोड़नी हो तो `ZONES` और उसका नाम `i18n.ts` में | `src/lib/time.ts` |
| नींद का रंग: 7 घंटे पर हरा, नीचे 6 पर पीला और 5 पर लाल, ऊपर 8 पर नीला और 9 पर बैंगनी। 6 से 8 घंटे ठीक माने हैं | `src/lib/sleep.ts` |
| "Analysis" window: "Me / Team" और अवधि ऊपर, फिर औसत, नींद, सदस्य, लक्ष्य, संध्या, ढाँचे | `src/components/Analysis.tsx` और `ReportParts.tsx` |
| Report के आँकड़े, और हर आँकड़े के लिए कम से कम कितनी रातें | `src/lib/report.ts` |
| हिंदी और English के सारे शब्द। भाषा ऊपर दाएँ button या सेटिंग से बदलती है, शुरुआत English से | `src/lib/i18n.ts` |
| ऊपर का 3D पर्वत: रस्सी पर टोली की जगह = पूरे दिनों का औसत / 365, हर रोशनी = एक सदस्य, आसमान = सदस्य की जगह का समय | `src/components/mountain.ts` |
| लक्ष्य बदलने से पुरानी entries का नतीजा नहीं बदलता | `entries` table में उस दिन का लक्ष्य रहता है |

## Deploy (Vercel + Neon)

1. Vercel में यह repository import करें। पहला build database न होने से रुकेगा, यह ठीक है।
2. **Storage → Neon** जोड़ें और project से connect करें। Region **Singapore** चुनें, क्योंकि `vercel.json` में functions वहीं चलते हैं। कोई और region चुनें तो `vercel.json` भी बदलें।
3. Environment variable `SETUP_TOKEN` जोड़ें (कम से कम 24 अक्षर, जैसे `openssl rand -hex 24` से)।
4. Redeploy करें। Tables build के समय अपने आप बनती हैं।
5. `/setup` खोलकर पहला admin बनाएँ, फिर `SETUP_TOKEN` हटाकर फिर deploy करें।
6. Admin page से सदस्य जोड़ें और हर एक को उसका link सीधे भेजें। एक दूसरा admin भी बनाएँ।

**Free plan और private repository:** Vercel का Hobby plan private repository से वही commit deploy करता है जिसका author उस Vercel account का मालिक हो ([docs](https://vercel.com/docs/deployments/troubleshoot-project-collaboration))। Public repository पर यह रोक नहीं है। Code में कोई password या data नहीं है।

**Preview deployments:** Neon में preview के लिए अलग branch चालू रखें, नहीं तो preview build असली database पर migration चलाएगा।

**Database की जगह:** 20 लोगों का पूरा साल करीब 7,300 entries है, यानी कुछ MB। Neon का free plan 1 GB देता है ([plans](https://neon.com/docs/introduction/plans), 27 दिसंबर 2026 को देखा)। औसत कहीं अलग से नहीं रखे जाते, हर बार असली entries से बनते हैं, इसलिए entry सुधारते ही हर आँकड़ा सही हो जाता है।

**Backup:** Neon का free plan सिर्फ़ 6 घंटे पीछे तक लौटा सकता है, इसलिए हफ़्ते में एक बार अपना backup लें:

```bash
# .env.local में DATABASE_URL की जगह Neon का unpooled URL रखें, फिर
npm run backup                       # backup-2027-01-08.json
```

लौटाने या किसी और Postgres पर ले जाने के लिए, नए खाली database पर:

```bash
# .env.local में नए database का URL रखें, फिर
npm run migrate
npm run restore -- backup-2027-01-08.json
```

भरे हुए database पर restore अपने आप रुक जाता है। File में password के hash और निजी कारण हैं, इसलिए उसे GitHub या WhatsApp पर न डालें (`.gitignore` में है)। Restore के बाद सब उसी password से दोबारा sign in करते हैं। Excel में देखने के लिए admin page पर CSV है।

**Admin password भूल जाएँ:** `SETUP_TOKEN` फिर लगाएँ और `/setup` पर वही username भरकर नया password रखें।

## अपने computer पर

Node 22.9+ और Postgres चाहिए। `.env.example` की copy `.env.local` नाम से बनाएँ, सारे command उसे अपने आप पढ़ते हैं।

```bash
npm install
npm run migrate
npm run seed -- 2027-03-04     # चाहें तो नमूना data, demo1 / demo-pass-1
npm run dev                    # नमूने के लिए .env.local में APP_NOW चालू करें
```

`APP_NOW` सिर्फ़ local पर तारीख बदलता है, Vercel पर अनदेखा रहता है।

## 3D पर्वत

बिना किसी library के, सीधे WebGL2 में। पहले तस्वीर (`public/scene/*.webp`) दिखती है, फिर 3D। जिस फ़ोन में WebGL2 न हो या data saver चालू हो, वहाँ तस्वीर ही रहती है। Screen से हटते ही चित्र बनना रुक जाता है।

आकार बदलना हो तो `node scripts/bake-mountain.mjs`, और आकार या रंग बदलने के बाद `node scripts/scene-pictures.mjs` चलाएँ।

## समय और USA वाला सदस्य

- तारीख, "आज और कल" वाली छूट और साल की शुरुआत, तीनों सदस्य की अपनी जगह के हिसाब से हैं। भारत में सुबह हो तब USA में पिछली शाम होती है, इसलिए board पर "वहाँ अभी बुधवार रात 8:40 है" दिखता है, "नहीं भरा" नहीं।
- न भरा दिन तभी छूटा गिना जाता है जब वह उस सदस्य की जगह पर पूरा बीत जाए। महीने का पड़ाव तब तय होता है जब आख़िरी सदस्य की छूट भी ख़त्म हो जाए।
- USA की घड़ियाँ 14 मार्च और 7 नवंबर 2027 को बदलती हैं। उन रातों की नींद असली मिनटों में गिनी जाती है (`minutesBetween`)।

## Report के आँकड़े

- रंग हर जगह एक ही मतलब रखते हैं: सुनहरा 95% या ज़्यादा, नीला बीच का, लाल 60% से कम (`toneOf`)।
- औसत 3 रातों से, पिछली अवधि से तुलना 5 से, "स्थिर" वाला माप 11 से ([Lau et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC10104388)), हफ़्ते का ढाँचा 14 से दिखता है।
- "स्थिर" का मतलब सोने के समय का standard deviation 30 मिनट तक ([Fischer et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC8503839) के अनुसार दो घड़ी-समय वाले data के लिए यही माप ठीक है)। 30 और 60 की सीमाएँ हमारी चुनी हुई हैं।
- नींद का सबसे अच्छा समय 7 घंटे और ठीक दायरा 6 से 8 घंटे, यह टोली का चुना हुआ नियम है। [AASM/SRS](https://pmc.ncbi.nlm.nih.gov/articles/PMC4434546/) की सलाह वयस्कों के लिए 7 घंटे या ज़्यादा की है, इसलिए 6 से 7 के बीच रंग हरे से हटने लगता है।

## Tests

```bash
npm run typecheck
DATABASE_URL=.../rope_test npm test    # database के नाम में "test" हो तभी store tests चलते हैं, और वे उसे खाली करते हैं
```

- `tests/every.test.ts` चुने हुए उदाहरण नहीं, हर संभव समय, तारीख और नींद जाँचता है: सोने के हर मिनट के साथ उठने का हर मिनट, साल का हर दिन, हर देश।
- `npm run crawl` (build के बाद) हर page को 11 नाज़ुक तारीखों पर, 5 तरह के सदस्यों और दोनों भाषाओं में खोलता है।

Browser tests: `tests/e2e.mjs` पूरा सफ़र और `tests/e2e-start.mjs` साल की शुरुआत और `tests/e2e-exam.mjs` परीक्षा के दिन और `tests/e2e-rush.mjs` पूरी टोली का पहला दिन व sign in बना रहना, `tests/e2e-admin.mjs` admin की एंट्री जाँचता है। GitHub पर हर push के साथ सब tests चलवाने हों तो [ci.yml](ci.yml) को `.github/workflows/ci.yml` पर copy करें।

सदस्यों को भेजने का संदेश [member-guide.md](member-guide.md) में है।
