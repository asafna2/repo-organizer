# תוכנית מימוש (PRD): Repo Organizer for GitHub

תוסף Manifest V3 שמארגן בקורפוס אחד את הריפוזיטוריז שסומנו בכוכב ואת הריפוזיטוריז שבבעלות המשתמש.

- תאריך: 2026-11-02
- סטטוס: טיוטה שממתינה לאישור
- בסיס: דוח המחקר מ-2026-11-02 (`reports/כלים לארגון ריפוזיטוריז בגיטהאב.md`) והערות המחקר ב-`research_notes/כלים לארגון ריפוזיטוריז בגיטהאב/`
- שם עבודה: "Repo Organizer for GitHub" (שם החבילה: `repo-organizer`). השם הולך לפי דפוס "X for GitHub" של תוספים קיימים [דוח §2], ואפשר לשנות אותו בסעיף 4.

**עדכון 2026-11-02:** לפי בקשת המשתמש נוספו FR-17 – קישורים לריפו ולתיקייה (מסמכי Drive, צ'אטים של deep research, מחקר מתחרים ואתרים), כולל שמירה מהירה של הלשונית הפתוחה; FR-18 – תת-תיקיות (תיקיות מקוננות עד 4 רמות); FR-19 – ריפוזיטוריז ששמורים בתוסף בלי כוכב, והוספה של ריפוזיטוריז מדף של ארגון או משתמש; ו-FR-20 – קיבוץ אוטומטי לפי בעלים. ברירת המחדל D12 עודכנה (popup קטן), ונוספו D38–D49, R21–R31, A36–A41 ו-37 משימות (סעיף 10). המונח 'אוספים' הוחלף ב'תיקיות' לפי בקשת המשתמש.

**עדכון 2026-11-02 (סבב 4):** נקבע סגנון חזותי אחד לכל המסכים, "קטלוג" (D50), עם ערכה בהירה וכהה ובחירה לפי המערכת (D51), רשת כרטיסים וירטואלית ומצב רשימה צפופה בלוח (D52), וריאנט "שקט" ל-UI המוזרק שעוקב אחרי מצב הצבע של GitHub (D53), ופונטים שנארזים בתוסף (D54). נבדק שמתג השפה מכסה אנגלית ו-LTR בכל משטח, ונוספו בדיקות היכן שחסרו. נוספו D50–D54, R32–R35, A42 ו-8 משימות.

**עדכון 2026-11-03:** לבקשת המשתמש, ה-repo נוצר עוד לפני P0: `git init -b main`, commit bootstrap יחיד על `main` עם `.gitignore`, `LICENSE` ו-`PRD.md`, ו-repo פרטי ב-GitHub ש-`main` נדחף אליו. בוצעו T0.01, T1.01 ו-T1.02, ומ-T1.15 בוצעו היצירה וה-push. בעקבות זה, גם P0 עובד לפי ER-6: ענף `chore/p0-spikes` ו-PR בסוף השלב. המשתמש לא רוצה GitHub בתשלום, ולכן נוספה D55: אין branch protection (ב-repo פרטי הוא בתשלום, והאכיפה היא ה-`pre-commit` של T1.13), וה-CI נבנה כך שיישאר במכסה החינמית של Actions.

### מקרא מקורות

| תג | מקור |
|---|---|
| `[דוח §1]` | הדוח, הפרק "GitHub נותנת 32 רשימות, אפס הערות ואפס תזכורות – ו-API שרוב הכלים לא מכירים" (שורות 7–35, כולל טבלה 1) |
| `[דוח §2]` | "תוספי דפדפן: שורד מלא אחד, ובית קברות של Manifest V2" (שורות 37–70) |
| `[דוח §3]` | "אפליקציות עצמאיות, CLI ו-AI: תגים והערות בסילו, אפס תאריכי מעקב" (שורות 72–107) |
| `[דוח §4]` | "מנהלי סימניות ו-PKM: רק Raindrop Pro ו-Notion מספקים תזכורת אמיתית" (שורות 109–133) |
| `[דוח §5]` | "חמש שנים של ביקוש ללא מענה, והלקח האדריכלי מהכלים שמתו" (שורות 135–155) |
| `[דוח §6]` | "הפער המדויק, ומה בדיוק התוסף צריך לכסות" (שורות 157–169) |
| `[דוח ט7]` | "טבלה 7 – מטריצת הפערים" (שורות 171–183) |
| `[דוח מסקנה]` | "מסקנה" (שורות 185–189) |
| `[GNF Qn]` | `research_notes/כלים לארגון ריפוזיטוריז בגיטהאב/github_native_features.md`, סעיף Qn: Q2 = Lists API; Q3 = Starred API וגרסאות API; Q4 = Topics; Q6 = ריפוזיטוריז בבעלות; Q10 = rate limits |
| `[BE KQn]` | `research_notes/כלים לארגון ריפוזיטוריז בגיטהאב/browser_extensions.md`, "Key question n": KQ5 = דפוסי כשל; KQ6 = תזכורות; KQ7 = Edge/Firefox |
| `[BE ראיות]` | אותו קובץ, "Per-tool evidence notes" (תחת Key question 1) |
| `[הנחה — לאימות: An]` | טענה שלא מופיעה במחקר. הפירוט ודרך האימות בסעיף 8 |
| `[ברירת מחדל]` | החלטת תכנון ולא טענה עובדתית. אפשר לשנות אותה בסעיף 4 |
| `[בקשת משתמש 2026-11-02]` | בקשה ישירה של המשתמש מ-2026-11-02 (קישורים לריפו ולתיקייה, תת-תיקיות, שמירה בתוסף בלי כוכב וקיבוץ לפי בעלים). לא מהמחקר |

---

## 1. תקציר

תוסף דפדפן אישי בקוד פתוח (Manifest V3, בסיס קוד אחד ל-Chrome, Edge ו-Firefox). הוא מאחד בקורפוס אחד את הריפוזיטוריז שהמשתמש סימן בכוכב ואת הריפוזיטוריז שבבעלותו, כולל פרטיים ו-forks. מעל הקורפוס התוסף מוסיף תגים פרטיים עם אוצר מילים משותף, הערות, תאריכי מעקב עם תזכורות, תיקיות ותור "לא מסווג". זה בדיוק החיתוך שאף כלי מתוחזק לא מכסה היום [דוח §6]. לבקשת המשתמש נוספו גם קישורים מהריפו ומהתיקייה לחומרים שמחוץ ל-GitHub – מסמכי Drive, צ'אטים של deep research, מחקר מתחרים ואתרים – כולל שמירה מהירה של הלשונית הפתוחה, ותת-תיקיות (FR-17, FR-18). אפשר גם לשמור ריפוזיטוריז בתוסף בלי לסמן אותם בכוכב, כולל הוספה מדף של ארגון, ולראות קיבוץ אוטומטי לפי בעלים (FR-19, FR-20) [בקשת משתמש 2026-11-02].

הנתונים נשמרים מקומית ב-IndexedDB, ויש ייצוא JSON מהיום הראשון. מעבר לזה יש שתי אפשרויות: סנכרון דרך Gist סודי, וכתיבה של תיקיות ל-GitHub Lists – המבנה היחיד ששורד אם הכלי מת [דוח §6], [דוח מסקנה]. ההצדקה לבנייה היא שימוש עצמי וקוד פתוח, לא מוצר מסחרי [דוח §6].

---

## 2. ניסוח מחדש של הדרישות

### 2.1 דרישות פונקציונליות

| ID | דרישה | שלב | מקור |
|---|---|---|---|
| FR-01 | קורפוס מאוחד משני מקורות. כוכבים: `GET /user/starred` עם `Accept: application/vnd.github.star+json`, שמחזיר `starred_at`. בבעלות: `GET /user/repos?affiliation=owner&visibility=all`, כולל פרטיים ו-forks. כל ריפו מופיע ברשומה אחת (מפתח `id`), גם כשהוא גם בכוכב וגם בבעלות. שני המקורות כבר מחזירים `topics`, `language`, `archived`, `fork` ו-`pushed_at`, כך שאין צורך בקריאה נפרדת לכל ריפו. מקור שלישי, "שמורים בתוסף", נוסף ב-FR-19 | P2 | [דוח §6], [GNF Q3], [GNF Q6] |
| FR-02 | סנכרון מלא ואינקרמנטלי: ידני, תקופתי ובהפעלת הדפדפן. ריפו שנעלם (unstar או מחיקה) מסומן `gone`, וכל המטא-דאטה של המשתמש עליו נשמרת. ב-unstar מתוך התוסף אפשר להשאיר אותו כשמור בתוסף (FR-19) | P2 | [דוח §1] |
| FR-03 | תגים פרטיים מרובים עם אוצר מילים אחד לכל המקורות: יצירה תוך כדי הקלדה, שינוי שם, מיזוג, מחיקה וצבע | P3 | [דוח ט7], [דוח §5] |
| FR-04 | הערה חופשית לכל ריפו. ההערה ניתנת לחיפוש ומוצגת בלוח הבקרה ובהזרקות ל-github.com | P3, P7 | [דוח ט7] |
| FR-05 | ייצוא וייבוא JSON: ולידציה ב-Zod, תצוגה מקדימה, גיבוי אוטומטי לפני ייבוא ואפשרות לבטל ייבוא. הקובץ כולל גם קישורים (FR-17), את עץ התיקיות (FR-18) ואת השמורים בתוסף (FR-19), וקובץ מגרסה קודמת מיובא בלי קישורים ובלי שמורים, ועם כל התיקיות ברמה העליונה | P3 | [דוח §6] |
| FR-06 | תיקיות מקומיות בלי תקרה. ריפו יכול להשתייך לכמה תיקיות, ואפשר לחפש, למיין ולסנן בתוך תיקייה – יכולת שחסרה ברשימות של GitHub. תיקיות יכולות להיות מקוננות (FR-18) | P4 | [דוח ט7], [דוח §1] |
| FR-07 | תור "לא מסווג" חוצה-קורפוסים (ריפו בלי תגים ובלי תיקיות), עם טריאז' מהמקלדת | P4 | [דוח §6], [דוח §5] |
| FR-08 | תאריך מעקב לכל ריפו: תצוגת "due", snooze, `chrome.alarms` עם התראות דפדפן, ו-badge על אייקון התוסף | P5 | [דוח §6], [דוח ט7], [BE KQ6] |
| FR-09 | חיפוש בשם, בתיאור, ב-topics, בהערות, בשמות התגים ובכותרות וב-hosts של הקישורים (FR-17). פילטרים: untagged, overdue, fork, archived, private, language, folder (כולל תת-תיקיות, FR-18), מקור (כוכב/בעלות/שמור בתוסף, FR-19), בעלים (FR-20), gone. מיון לפי `starred_at`, `pushed_at`, תאריך מעקב, שם ומספר כוכבים | P2–P5 | [דוח ט7] |
| FR-10 | פעולות bulk על בחירה מרובה (תג, תיקייה, תאריך, unstar), תמיד עם preview ועם undo | P6 | [דוח ט7], [BE ראיות] |
| FR-11 | הצעות תיוג אוטומטי מ-Topics ומשפת התכנות: סף תדירות, תקרת הצעות ואישור מפורש. אף פעם לא החלה גורפת | P6 | [דוח §6], [BE ראיות] |
| FR-12 | הזרקה קלה שאפשר להסתיר ל-`?tab=stars`, ל-`?tab=repositories` ולדף הריפו. ההזרקה מציגה גם את תאריך הכוכב, ש-GitHub לא מציגה, ואת הקישורים של הריפו (FR-17): מספר בשורות של שני הטאבים, ורשימה עם הוספה בדף הריפו. מ-FR-19 גם picker להוספת ריפוזיטוריז מדפי ארגון ומשתמש, וסימון של ריפו ששמור בתוסף בדף הריפו. ה-UI המוזרק בסגנון "שקט" שעוקב אחרי מצב הצבע של GitHub (D53) | P7 | [דוח §6], [דוח §1] |
| FR-13 | סנכרון אופציונלי בין מכשירים דרך Gist סודי, כולל קישורים (FR-17), עץ התיקיות (FR-18), השמורים בתוסף ו-batches של ייבוא (FR-19) | P8 | [דוח §6], [דוח ט7] |
| FR-14 | כתיבה אופציונלית של תיקיות ל-GitHub Lists דרך GraphQL, וייבוא חד-פעמי של Lists קיימות כתיקיות ברמה העליונה. תיקייה ממופה נכתבת יחד עם כל הצאצאים שלה לרשימה אחת שטוחה (FR-18). רק ריפוזיטוריז בכוכב נכתבים: ריפו ששמור בתוסף מדולג, עם הערה והצעה לסמן אותו בכוכב (FR-19) | P9 (ייבוא: P4) | [דוח §6], [GNF Q2] |
| FR-15 | מסך הגדרות עם הצהרה מפורשת: "אין שרת, אין analytics". ההגדרות כוללות גם ערכת נושא (בהירה, כהה או לפי המערכת, D51) ומצב תצוגה (כרטיסים או רשימה צפופה, D52) | P2 | [דוח §6] |
| FR-16 | ממשק דו-לשוני (en/he) עם תמיכה מלאה ב-RTL מהיום הראשון, ו-LTR באנגלית בכל משטח: לוח, popup, תפריט הקשר, UI מוזרק, onboarding, טריאז' והוספה מדף בעלים (T7.28) | P1 ואילך | [ברירת מחדל] |
| FR-17 | קישורים לריפו ולתיקייה – למשל מסמך ב-Google Drive, צ'אט של deep research, מחקר מתחרים או כל אתר רלוונטי. כל קישור הוא URL ועוד כותרת (ועוד חותמות זמן). הוספה, עריכת כותרת, הסרה וסידור מחדש. הסוג (Google Drive, צ'אט AI כמו Claude, ChatGPT, Gemini ו-Perplexity, GitHub, Notion, וידאו, אתר) מזוהה מקומית מה-hostname בלבד. הקישורים מוצגים בפאנל הפרטים בלוח, כ-chip עם מספר בכרטיסים ובשורות של כל תצוגות הלוח, כמספר בהזרקות לטאב הכוכבים ולטאב הריפוזיטוריז, וכרשימה עם פעולת הוספה בפאנל של דף הריפו. שמירה מהירה של הלשונית הפעילה כקישור לריפו אחד או יותר או לתיקייה, מה-popup או מתפריט ההקשר | P3 (ריפו), P4 (תיקייה), P7 (הזרקות ושמירת טאב) | [בקשת משתמש 2026-11-02] |
| FR-18 | תת-תיקיות, עד 4 רמות (תיקייה ברמה העליונה היא רמה 1). ריפו יכול להשתייך לכמה תיקיות בכל רמה, וחברות בכל רמה מוציאה אותו מתור "לא מסווג". בחירת תיקייה מציגה את הריפוזיטוריז שלה ואת כל מה שבצאצאים שלה, והמונים סופרים ריפוזיטוריז ייחודיים כולל הצאצאים. יצירת תת-תיקייה, שינוי שם, העברה תחת תיקייה אחרת ("העברה אל…"; גרירה – אופציונלית) ומחיקה: כברירת מחדל תת-התיקיות של התיקייה שנמחקה עולות רמה אחת, וריפוזיטוריז אף פעם לא נמחקים – הם רק מאבדים את החברות בה. פירורי לחם (breadcrumbs) בכותרת התיקייה. קיפול ופתיחה בעץ שבסרגל הצד (מצב UI, נגיש מהמקלדת, עם `aria-expanded`). העץ מוצג גם בפאנל הפרטים, בתור הטריאז' וב-popup השמירה. אפשר לצרף קישורים (FR-17) לתיקייה בכל רמה | P4 (מיזוג ב-Gist: P8; Lists: P9) | [בקשת משתמש 2026-11-02] |
| FR-19 | מקור שלישי לקורפוס, "שמורים בתוסף": ריפוזיטוריז שנשמרים רק בתוסף, בלי כוכב ובלי בעלות. מצב השמירה הוא נתון משתמש (`SavedRepo` עם `savedAt`), ולכן הסנכרון לא מוחק אותו. מעברים: סימון בכוכב של ריפו שמור הופך אותו לריפו בכוכב, ו-unstar מתוך התוסף מציע "להשאיר כשמור בתוסף" או "הסרה". פילטר המקור והמונים כוללים "שמורים בתוסף", ובכרטיס (או בשורה) מוצג סימן סימנייה. ריפו שמור לא מופיע בהזרקה לטאב הכוכבים (הוא לא שם), אבל מופיע בלוח ובפאנל של דף הריפו; בדף של ריפו שלא בקורפוס הפאנל מציע "שמירה בתוסף", ובלוח אפשר לשמור לפי `owner/name` או URL. רענון ה-metadata של השמורים ב-GraphQL, עד 100 ריפוזיטוריז לבקשה ולא קריאת REST לכל ריפו; ריפו שמור שנעלם הופך ל-`gone`, ונתוני המשתמש נשמרים (כמו FR-02). שיקוף ל-Lists כולל רק ריפוזיטוריז בכוכב: ריפו שמור בתיקייה ממופה מדולג, עם הערה גלויה והצעה לסמן אותו בכוכב. **הוספה מדף בעלים:** בדפי ארגון ומשתמש (`github.com/<owner>`, `github.com/<owner>?tab=repositories`, `github.com/orgs/<org>/repositories`) ה-content script מציג picker. הרשימה באה מה-API דרך ה-background (`GET /orgs/{org}/repos` או `GET /users/{user}/repos`, עם דפדוף), ולעולם לא מה-DOM. forks ו-archived מוסתרים כברירת מחדל, עם מתג ומונה גלוי של המוסתרים. לכל שורה: תיבת סימון, תיקיית יעד (ברירת מחדל: תיקייה חדשה בשם הבעלים, שנוצרת באישור) ובחירה בין כוכב לשמירה – ברירת מחדל גלובלית ועקיפה לכל שורה. ריפוזיטוריז שכבר בכוכב או שמורים מסומנים ולא נוספים שוב. האישור מציג preview (כמה יסומנו בכוכב, כמה יישמרו ואילו תיקיות ייווצרו), ו-undo מבטל: מסיר את הכוכבים שהוסיף, מסיר את השמירות שהוסיף ומוחק תיקיות שיצר אם הן ריקות. כתיבות הכוכב עוברות ב-throttle המשותף (60 לדקה, 450 לשעה), עם התקדמות והמשך אחרי הפסקה. בלי הרשאת Starring write כל השורות עוברות לשמירה בלבד, עם הסבר בשורה אחת והפניה לשלב ההרשאות. התיוק ידני: אין תיוק אוטומטי לפי topics או שפה | P3 (מקור שמור), P6 (unstar), P7 (הוספה מדף בעלים), P8 (סנכרון), P9 (Lists) | [בקשת משתמש 2026-11-02] |
| FR-20 | קיבוץ אוטומטי לפי בעלים: חלק "ארגונים" בסרגל הצד מציג את הבעלים (ארגונים ומשתמשים, כולל המשתמש עצמו) עם מונה של ריפוזיטוריז פעילים מכל המקורות, מהגדול לקטן (בשוויון – לפי שם). מוצגים 8 הראשונים, והשאר תחת "עוד". בחירת בעלים מסננת את הרשימה. אין שינוי במודל הנתונים: הקבוצות נגזרות מ-`ownerLogin`. האייקון שונה מזה של התיקיות, כי קבוצת בעלים נוצרת אוטומטית ותיקייה נוצרת ידנית | P4 | [בקשת משתמש 2026-11-02] |

### 2.2 דרישות לא-פונקציונליות

| ID | דרישה | מקור |
|---|---|---|
| NFR-01 | Manifest V3 בלבד; בסיס קוד אחד ל-Chrome, Edge ו-Firefox (WXT) | [דוח §6]. MV2 הושבת ב-24.7.2025 והוסר מהחנות ב-31.8.2026 [דוח §2] |
| NFR-02 | הרשאות מינימליות, בלי שרת, בלי analytics ובלי קוד מרוחק | [דוח §5] (משתמשים סירבו לתת ל-Astral גישת כתיבה מלאה), [דוח §6] |
| NFR-03 | local-first: IndexedDB כמסד הראשי ו-`chrome.storage.local` למצב קל. לעולם לא `chrome.storage.sync` כמסד (בערך 100 KB, 512 פריטים, 8 KB לפריט) | [דוח §6], [BE KQ5] |
| NFR-04 | סנכרון מלא של 5,000 פריטים ≈ 50 בקשות REST, כאחוז אחד מהתקציב השעתי. יעדי תכנון: חיפוש+סינון+מיון תוך 50ms לכל היותר ל-10,000 רשומות; טעינת לוח הבקרה תוך 1.5 שניות לכל היותר; גלילה חלקה ב-10,000 רשומות בשני מצבי התצוגה, כלומר בלי long task מעל 50ms בזמן גלילה (D52) | [דוח §1]; היעדים: [ברירת מחדל] |
| NFR-05 | עמידות: אין מצב ארוך-טווח בזיכרון של ה-background; סנכרון ו-outbox ממשיכים מנקודת ביקורת; כשל הזרקה פוגע רק בנוחות | [דוח §6], [BE KQ5] |
| NFR-06 | אבטחה: הטוקן לא יוצא מ-`storage.local` – לא לייצוא, לא ל-Gist, לא ללוגים ולא ל-content scripts. Zod בכל גבול. הממשק אומר בכנות איך הטוקן נשמר | סעיף 3.10 |
| NFR-07 | איכות: כללי ההנדסה ER-1 עד ER-8 | סעיף 5.0 |
| NFR-08 | עמידות נתונים: ייצוא JSON, `navigator.storage.persist()`, Gist, ו-Lists כשכבת הישרדות | [דוח §6], [דוח מסקנה] |
| NFR-09 | נגישות: ניווט מלא מהמקלדת בתור הטריאז', בדיאלוגים וב-bulk; ניגודיות WCAG AA בערכה הבהירה ובכהה, כולל צבע ההדגשה (D50, D51) | [ברירת מחדל] |

### 2.3 לא בתכולה / later

- תיוג או סיווג בעזרת AI (כמו ב-BGSM, ב-GSM וב-StarDash) – לא בתכולה [דוח §2], [דוח §3].
- כתיבת Topics ל-GitHub – לא בתכולה. נקודת הקצה היא `PUT /repos/{owner}/{repo}/topics`, היא דורשת הרשאת Administration, ו-Topics תמיד ציבוריים [דוח §1].
- archive, delete או privatize בכמות לריפוזיטוריז בבעלות (התחום של GitFit) – לא בתכולה [דוח §3].
- עץ רשימות בשמות `parent/child` (כמו ב-Nested star lists) – later [דוח §2]. העץ המקומי עצמו בתכולה (תת-תיקיות, FR-18), והשיקוף שלו ל-Lists שטוח (D44).
- סנכרון דו-כיווני מלא עם Lists – later. בתכולה: כתיבה חד-כיוונית, ואימוץ שינויים שנעשו ב-GitHub דרך התצוגה המקדימה.
- ייצוא תאריכי מעקב ל-ICS, ל-Raindrop או ל-Todoist – later (Phase 11) [דוח §6].
- OAuth device flow – later (Phase 11).
- side panel – later (Phase 11). הוא קיים ב-Chrome 114 ואילך [BE KQ7], אבל ב-Firefox המימוש שונה [הנחה — לאימות: A16].
- push לנייד – לא אפשרי מתוסף דפדפן. התחליף הוא ייצוא (later) [דוח §6].
- ריפוזיטוריז של ארגונים או כ-collaborator – later. טוקן fine-grained קשור ל-resource owner יחיד [GNF Q2]. ריפוזיטוריז ציבוריים של ארגון או של משתמש אחר אפשר לשמור בתוסף או לסמן בכוכב (FR-19).
- הערות על ריפו שלא נמצא בקורפוס – מ-FR-19 שומרים אותו קודם בתוסף (גם מהפאנל של דף הריפו), ואז מוסיפים הערה.
- מידע upstream ל-forks (כמה מאחור, האם נטוש) – later, תלוי ב-S6 [דוח ט7]. (2026-11-08: "כמה מאחור" הוקדם לבקשת המשתמש, D57 ו-T11.06. "האם נטוש" נשאר later.)
- מעקב releases וציון "בריאות" – לא בתכולה [דוח §3].
- הצפנת תוכן ה-Gist בסיסמה – later.
- Safari, חנויות Opera ו-Brave, ריבוי חשבונות ומונטיזציה – לא בתכולה. אין ראיות לנכונות לשלם [דוח §6].
- תצוגה מקדימה של קישורים (unfurl), שליפה של כותרות או favicons מהדף, בדיקת קישורים שבורים, והעלאה או אחסון של קבצים – לא בתכולה. אין קריאות רשת לאתרי צד שלישי (NFR-02), וקישור רק מצביע על החומר ולא שומר עותק שלו (FR-17).
- תיוק אוטומטי של ריפוזיטוריז מיובאים לפי topics או לפי שפה – לא בתכולה. בארגונים רבים ה-topics ריקים והשפה המזוהה מטעה (למשל לוחות KiCad מזוהים כ-HTML), ולכן התיוק בייבוא ידני (FR-19).

---

## 3. ארכיטקטורה

### 3.1 הקשרי ריצה (extension contexts)

| הקשר | entrypoint | אחריות | הערות |
|---|---|---|---|
| background | `src/entrypoints/background.ts` | ניתוב הודעות; alarms (סנכרון, המשך ריצה, תזכורות, Gist, outbox, המשך ייבוא); התראות; badge; סנכרון כשהלוח סגור; מ-P7 גם תפריט ההקשר וקריאת הלשונית הפעילה לשמירה מהירה (FR-17) | ב-Chromium זה service worker. ב-Firefox MV3 זה event page, ו-WXT מפשט את ההבדל [הנחה — לאימות: A16]. אין בו מצב ארוך-טווח בזיכרון |
| dashboard (המסך הראשי) | `src/entrypoints/dashboard/` → `dashboard.html` (unlisted page שנפתח בלשונית) | רשימה, חיפוש, פילטרים, תגים, הערות, קישורים, תיקיות, due, bulk, ייבוא/ייצוא, הגדרות, אבחון | נפתח בלחיצה על האייקון (`action.onClicked` → `tabs.create`) [הנחה — לאימות: A26]; מ-P7 – מהכפתור ב-popup (D12). הנתיב `#/capture` מציג את טופס השמירה כשמגיעים מתפריט ההקשר. כשהלוח פתוח, סנכרון כבד רץ בתוכו, ואין סכנת eviction |
| options | `src/entrypoints/options/` | הפניה ל-`dashboard.html#/settings` | כדי שתפריט ה-Options של הדפדפן יעבוד |
| content script (מ-P7) | `src/entrypoints/github.content/index.ts` | badges ועורך קטן ב-github.com, ו-picker להוספה מדפי ארגון ומשתמש (FR-19). הסגנון "שקט" ועוקב אחרי מצב הצבע של GitHub (D53) | Shadow DOM. לא ניגש לטוקן ולא ל-IndexedDB של התוסף (origin אחר), ומדבר רק עם ה-background |
| popup (מ-P7; D12 עודכנה ב-2026-11-02) | `src/entrypoints/popup/` → `popup.html` [ברירת מחדל] | שמירת הלשונית הפעילה כקישור לריפו אחד או יותר או לתיקייה (FR-17), ופתיחת הלוח | קטן: בלי סנכרון ובלי עריכה מעבר לשמירה. ערכת הנושא לפי ההגדרה (D51). קורא וכותב ל-IndexedDB ישירות דרך ה-stores, כמו הלוח, ואת ה-URL והכותרת מקבל מה-background (`capture/activeTab`). עד P7 אין popup, והלחיצה על האייקון פותחת את הלוח (הערך הקודם של D12) |
| side panel | אין (later) | – | – |

```
content script (github.com, Shadow DOM)  +  popup.html (P7: capture/activeTab only)
      |  runtime.sendMessage (Zod-validated, ApiResponse<T>)
      v
background (SW / event page) ----fetch----> api.github.com (REST, GraphQL, Gists)
      |   P7: contextMenus.onClicked + activeTab -> url/title of the clicked tab only; link targets are never fetched
      v
IndexedDB "repo-organizer" (Dexie)  <---- dashboard.html, popup.html (React; read/write directly, same origin)
chrome.storage.local (settings, token, progress, locks)  --storage.onChanged-->  dashboard
```

### 3.2 העברת הודעות

- הפרוטוקול מוגדר ב-`src/shared/messaging/protocol.ts` כ-discriminated union של Zod לפי `type`. כל תשובה היא `ApiResponse<T>` = `{ success: boolean; data?: T; error?: string }`, לפי הדפוס שב-CLAUDE.md של המשתמש.
- מה-content script ל-background (עודכן 2026-11-03 אחרי סקירת האבטחה של שלב 7; הרשימה המדויקת נעולה בבדיקה של הפרוטוקול, וכל סוג חדש הוא שינוי שנסקר):
  - `annotations/byFullNames` (עד 200 שמות): רק מטאב הכוכבים או מטאב הריפוזיטוריז של בעל הטוקן (M1). התשובה כוללת `linkCount`, בלי כתובות ובלי כותרות. (2026-11-08, סקירת האבטחה של תיקוני ההמשך, LOW-3: גם לא מדף ריפו ששואל על עצמו, כי מאז L-3 הפאנל הסגור זהה לכל ריפו והדף לא מבקש סיכום.) (2026-11-08, סבב 4: הנימוק של L-3 כבר לא נכון מאז D56 – הפאנל הסגור אומר מיד אם הריפו בספרייה ומה מצב ה-fork, דרך `annotations/state`. ההגבלה נשארת, כי דף ריפו לא צריך סיכום: ההערה, הקישורים והתגים מגיעים רק אחרי "הצגת הפרטים".)
  - (2026-11-08, סבב 3, D56) `annotations/state`, רק לריפו שבדף ובלי עלות: האם הריפו בספרייה, מצב ה-fork כשהוא fork של המשתמש (D57), ומצב ה-fork של המשתמש מהריפו הזה (לפי `parentKey`) – בלי הערה, קישורים או תגים. `owner/libraryCount`, רק לבעלים של הדף, בעלות של בקשת טוקן: N, הריפוזיטוריז הציבוריים של הבעלים שבספרייה, ו-M, ה-`public_repos` מ-`GET /users/{login}`, שנשמר בזיכרון שעה לכל בעלים יחד עם הסוג; בלי טוקן או בכשל M הוא null. זו ההרחבה של `mayReadSummaries` שהמשתמש ביקש, רק לחברות, למונים של בעלים ולמצב forks: `annotations/byFullNames` נשאר רק לטאבים של בעל הטוקן, וההערה המלאה והקישורים רק אחרי "הצגת הפרטים". `inject/diagnostic` מקבל גם `reason: hidden-host` עם `anchor: host` ו-`property`, שם הבדיקה שדחתה לחיצה (סקירת הקוד הסופית M1). (2026-11-08, סבב 4, סקירת האבטחה LOW-1 ו-LOW-2: `owner/libraryCount` כבר לא עולה בקשת טוקן אלא דלי משלה (התקציב למטה), כי היא נשלחת כשסרגל הבעלים עולה ולא מלחיצה; 404 או תשובה שנכשלה בוולידציה של `GET /users/{login}` נשמרים בזיכרון לאותה שעה, כך שדף שמנווט ל-logins שלא קיימים לא עולה בקשה בכל ביקור. `annotations/state` נשארת בלי בקשת טוקן, אבל לשונית שואלת בה על עד 20 ריפוזיטוריז שונים בדקה.) (עודכן 2026-11-12, D59: לריפו בספרייה התשובה כוללת גם `summary` – עד 4 תיקיות ותגים, `moreCount` ו-`hasNote` – רק בדלי `names` של עד 5 ריפוזיטוריז שונים ללשונית בדקה; מעבר לו התשובה בלי summary. דלי `state` נשאר 20.) (עודכן 2026-11-13, D60: `hasNote` יצא מה-summary, ונוספו לו `noteStart` – עד 500 התווים הראשונים של ההערה, `noteCut`, `links` – עד 3 קישורים ראשונים, כל אחד מזהה, host וכותרת, לעולם לא ה-URL – ו-`linkCount`, באותו דלי `names`.)
  - `annotations/get` ו-`annotations/update`, רק לריפו שבדף. הערה ריקה נדחית (`errors.inject.useDashboard`): מוחקים בלוח (M3). (2026-11-04, סקירת האבטחה של ה-UI, M-2: `annotations/update` מוסיף תג אחד, `addTagId`, בטרנזקציה של ה-store, ולעולם לא מקבל את כל קבוצת התגים, כך שמ-github.com אי אפשר להסיר תג, ותג שכותב אחר הוסיף בינתיים נשאר.)
  - `tags/search`, `tags/create`. (2026-11-04, L-5: `folders/list` הוסרה, כי אף משטח מוזרק לא מציג תיקיות.)
  - `dashboard/open`: מ-github.com רק `#/`, `#/due`, `#/settings`, `#/owner-import/<login>` ו-`#/repo/<owner>/<name>`, אחרי ולידציה של ה-login ושם הריפו (L4). מדפי התוסף – כל נתיב `#/...` לפי ה-regex.
  - `inject/context` (ה-login של הטוקן, השפה, המתגים ו-`hiddenHere` של הדף השולח בלבד) ו-`inject/hidePage` עם `pageKey` של הדף שהוצג (L3), ו-`inject/diagnostic`.
  - מ-FR-17, רק לריפו שבדף: `links/listByOwner` (מזהה, host, כותרת ומיקום לכל קישור – לעולם לא ה-URL), `links/add`, `links/update` (גם הן עונות ב-host), ו-`links/open`: ה-background פותח את הקישור בלשונית חדשה ב-`tabs.create`, בלי הרשאת `tabs` (M1).
  - מ-FR-19: `saved/add` (רק לריפו שבדף). (2026-11-04, L-5: `owner/listRepos` כבר לא מתקבלת מה-content script, גם לא מהדף של אותו בעלים, כי הכפתור המוזרק רק פותח את הלוח; ה-content script שולח רק את הסוגים שה-`senders` שלהם כוללים את `github-content`.)
  - אין מחיקה מ-github.com: `links/remove` ו-`saved/remove` הוסרו, והפאנל פותח את הלוח ב-`#/repo/<owner>/<name>` (M3).
- מדפי התוסף בלבד: `owner/listRepos` (לכל בעלים: ה-picker והאישור בלוח, בנתיב `#/owner-import/<login>`), `owner/import`, `owner/importStatus` ו-`owner/undoImport` (M3).
- תקציב לכל לשונית של github.com (M3, `shared/messaging/content-budget.ts`): לכל `sender.tab.id`, בדקה נעה – עד 20 כתיבות שנוגעות לכל היותר ב-3 ריפוזיטוריז שונים, עד 10 בקשות שמוציאות מהטוקן (`saved/add`, ו-`dashboard/open` של `#/owner-import/<login>`; ועד 30 בכל הלשוניות יחד), עד 10 פתיחות (`links/open`, `dashboard/open`) ועד 10 דיווחי אבחון. העלות של כל הודעה מוגדרת בפרוטוקול ונעולה בבדיקה; קריאות חינם. בקשה שנדחתה (`errors.inject.busy`) לא נספרת. הודעה עם עלות בלי `sender.tab` נדחית. התקציב בזיכרון של ה-worker: worker שנעצר מתחיל דקה חדשה, כך שהגבול לכל היותר מוכפל. (2026-11-04, L-4: `dashboard/open` של `#/owner-import/<login>` מ-github.com עולה גם בקשת טוקן, כי הנתיב מבקש את רשימת הבעלים כשהוא נפתח; עלות לפי ה-payload מוגדרת בפרוטוקול, `payloadCost`.) (2026-11-08, סבב 4, סקירת האבטחה LOW-1 ו-LOW-2: `owner/listRepos` יצאה מהרשימה, כי היא מתקבלת רק מדפי התוסף (L-5). נוספו שני דליים שסופרים שמות שונים, וחזרה על שם שכבר נספר חינם ולא נשמרת: `owner/libraryCount` (`lookup`) – עד 5 בעלים שונים לכל לשונית ועד 15 בכל הלשוניות בדקה, בלי לגעת בתקציב של הטוקן, כך ש-`saved/add` ו"הוספת החסרים" לא נחסמים בגלל דף שמנווט ל-logins אקראיים; ו-`annotations/state` (`state`) – עד 20 ריפוזיטוריז שונים לכל לשונית בדקה. בקשה שנדחתה עונה `errors.inject.busy`, והשורה נשארת ריקה, בשקט.)
- מה-popup ל-background (מ-P7): `capture/activeTab`. ה-background מחזיר את ה-URL והכותרת של הלשונית הפעילה, או את `capture.pending` מתפריט ההקשר אם קיים, אחרי ולידציה בסכמת הקישור. את הקישורים עצמם ה-popup כותב ישירות ל-IndexedDB דרך `link-store`, כמו הלוח (אותו origin). גם הנתיב `dashboard.html#/capture` משתמש ב-`capture/activeTab`.
- תפריט ההקשר (מ-P7): `contextMenus.onClicked` מגיע ל-background עם `linkUrl` או `pageUrl` ועם `tab.title`, תחת ההענקה של `activeTab` שהלחיצה נותנת [הנחה — לאימות: A37]. ה-background מאמת, שומר `capture.pending` ופותח את `dashboard.html#/capture`.
- מהלוח ל-background (2026-11-08, סבב 3: גם `forks/refresh` ל-fork אחד או לכל ה-forks של המשתמש, D57): `sync/start`, `sync/cancel`, `gist/syncNow`, `lists/runNow`, `reminders/recheck`.
- מה-background ללוח:
  - התקדמות דרך המפתח `sync.progress` ב-`storage.local` ו-`storage.onChanged`. זה שורד הפעלה מחדש של ה-SW.
  - רענון נתונים דרך `liveQuery` של Dexie [הנחה — לאימות: A20], עם fallback להודעה `db/changed`.
- הגנה: ה-background מקבל הודעות מ-content script רק אם `sender.id === browser.runtime.id` ו-`sender.url` מתחיל ב-`https://github.com/`. יש מגבלות גודל: הערה עד 20,000 תווים, ועד 200 שמות לבקשה. (L5, 2026-11-03: ה-URL מפוענח וחייב `protocol` של `https:`, כי ל-`blob:https://github.com/...` יש אותו origin; ובדף תוסף `sender.origin`, כשהדפדפן מדווח עליו, חייב להיות המקור של התוסף. בדיקות דף הריפו והבעלים מול `sender.url` הן בדיקות עקביות, לא גבול אבטחה, כי דף יכול לשנות את ה-URL ב-`pushState`.)
- הגנה על הודעות הקישורים (FR-17): הודעות מדפי התוסף (popup, הלוח) מתקבלות רק אם `sender.id === browser.runtime.id` ו-`sender.url` מתחיל ב-`browser.runtime.getURL('/')`. `capture/activeTab` מתקבלת רק מדפי התוסף, ולעולם לא מ-content script. `links/*` מ-content script מתקבלות רק כש-`sender.url` הוא הדף של הריפו המבוקש (השוואה ל-`fullName`). מגבלות גודל: URL עד 2,048 תווים, כותרת עד 200 תווים, ועד 50 קישורים לבעלים. ה-content script לא שולף אף URL ולא ניגש ללשוניות אחרות.
- הגנה על הודעות הבעלים והשמירה (FR-19): `owner/listRepos` מ-content script מתקבלת רק כש-`sender.url` הוא דף בעלים של אותו login (מדפי התוסף – בלי בדיקת דף), הודעות הייבוא רק מדפי התוסף, ו-`saved/add` רק לריפו שבדף, כמו `links/*`. ה-login עובר regex של GitHub (אותיות, ספרות ומקף, עד 39 תווים) לפני כל בקשה. מגבלות גודל: עד 100 שורות לעמוד ב-`owner/listRepos`, ועד 500 פריטים ל-`owner/import`. התשובה ל-content script כוללת רק את השדות שה-picker מציג.
- ה-stores (`tag-store`, `note-store` וכו') מממשים ממשק בסגנון Repository – `findAll`, `findById`, `create`, `update`, `delete` – לפי הדפוס שב-CLAUDE.md.

### 3.3 מודל נתונים

נתוני GitHub (`Repo`) ונתוני המשתמש נשמרים בטבלאות נפרדות. הסנכרון כותב רק ל-`repos`, ולכן הוא לעולם לא יכול לדרוס תג, הערה, קישור או תאריך. כל רשומה שהמשתמש יוצר נושאת `SyncMeta` כבר מ-P3, כדי ש-Gist sync (P8) לא ידרוש מיגרציה.

```ts
// src/shared/db/types.ts -- illustrative only
type IsoDateTime = string; // ISO 8601 UTC, validated with Zod at boundaries

interface SyncMeta {                       // every user-authored record (from Phase 3)
  readonly updatedAt: IsoDateTime;         // monotonic per device
  readonly deletedAt: IsoDateTime | null;  // tombstone
  readonly deviceId: string;
}

interface Repo {                           // GitHub-derived; written only by the sync engine
  readonly id: number;                     // REST `id` -- primary key (A8)
  readonly nodeId: string;                 // REST `node_id` -- GraphQL itemId (A4, S6)
  readonly fullName: string;               // `owner/name` -- display + DOM matching
  readonly ownerLogin: string;
  readonly htmlUrl: string;
  readonly description: string | null;
  readonly topics: readonly string[];
  readonly language: string | null;
  readonly stargazersCount: number;
  readonly isFork: boolean;
  readonly isArchived: boolean;
  readonly isPrivate: boolean;
  readonly createdAt: IsoDateTime;
  readonly pushedAt: IsoDateTime | null;
  readonly starredAt: IsoDateTime | null;  // from the star+json wrapper
  readonly sources: { readonly starred: boolean; readonly owned: boolean }; // saved (FR-19) is user data: SavedRepo, joined in RepoView
  readonly seen: { readonly starredRunId: string | null; readonly ownedRunId: string | null };
  readonly status: 'active' | 'gone';
  readonly goneAt: IsoDateTime | null;
}

interface Tag extends SyncMeta { readonly id: string; readonly name: string; readonly normalized: string; readonly color: string | null }
interface RepoTag extends SyncMeta { readonly repoId: number; readonly tagId: string; readonly origin: 'manual' | 'suggested' }
interface Note extends SyncMeta { readonly repoId: number; readonly body: string } // <= 20,000 chars

interface FollowUp extends SyncMeta {
  readonly repoId: number;
  readonly dueAt: IsoDateTime;
  readonly snoozedUntil: IsoDateTime | null;
  readonly nextFireAt: IsoDateTime | null; // snoozedUntil ?? dueAt while open; null when done (drops out of index)
  readonly reason: string | null;          // <= 280 chars
  readonly status: 'open' | 'done';
  readonly lastNotifiedAt: IsoDateTime | null;
}

interface Folder extends SyncMeta {
  readonly id: string;
  readonly parentId: string | null;        // FR-18: null = top level (level 1); no cycles; depth <= 4
  readonly name: string;                   // FR-18: unique among siblings (trim + NFC + case-insensitive), not globally
  readonly description: string | null;     // the folder's note on its page (2026-11-08): <= 20,000 chars like a note (was 500)
  readonly position: number;               // FR-18: order among siblings (was sortOrder)
  readonly githubList: {                   // set only when mapped to a GitHub List (Phase 9)
    readonly listId: string; readonly name: string; readonly isPrivate: boolean; readonly lastPushedAt: IsoDateTime | null;
  } | null;
}
interface FolderItem extends SyncMeta { readonly folderId: string; readonly repoId: number }

interface Link extends SyncMeta {          // FR-17; one record per link; <= 50 live links per owner (D39)
  readonly id: string;                     // crypto.randomUUID() (D30)
  readonly repoId: number | null;          // owner: exactly one of repoId / folderId is set (Zod refine)
  readonly folderId: string | null;        // a folder at any level (FR-18)
  readonly url: string;                    // normalized; http: or https: only; <= 2048 chars (3.10)
  readonly title: string;                  // <= 200 chars; empty input becomes the hostname
  readonly position: number;               // order within the owner; a move rewrites only this record
  readonly createdAt: IsoDateTime;         // kind is not stored: derived from the hostname (D38)
}

interface SavedRepo extends SyncMeta {     // FR-19: kept in the extension without a star; key: repoId
  readonly repoId: number;
  readonly nodeId: string;                 // batched GraphQL refresh: nodes(ids:) (3.5)
  readonly fullName: string;               // shown before the first refresh; dropped in Gist for private repos (3.7)
  readonly savedAt: IsoDateTime;
  readonly importBatchId: string | null;   // set when saved by an owner-page import (undo)
}

interface ImportBatch extends SyncMeta {   // FR-19: one confirmed import from an owner page (resume + undo)
  readonly id: string;
  readonly ownerLogin: string;
  readonly originDeviceId: string;         // only this device runs the pending star writes (3.7)
  readonly createdAt: IsoDateTime;
  readonly createdFolderIds: readonly string[]; // undo deletes them only if still empty
  readonly items: readonly {               // <= 500 per batch
    readonly repoId: number;
    readonly action: 'star' | 'save';
    readonly folderId: string | null;
    readonly status: 'pending' | 'done' | 'failed' | 'skipped'; // skipped: already starred or saved
  }[];
  readonly undoneAt: IsoDateTime | null;
}

interface SyncState {
  readonly key: 'starred' | 'owned' | 'lists' | 'gist';
  readonly phase: 'idle' | 'running' | 'error';
  readonly mode: 'full' | 'incremental' | null;
  readonly runId: string | null;
  readonly nextUrl: string | null;          // checkpoint: Link rel="next"
  readonly highWaterMark: IsoDateTime | null; // newest starred_at seen
  readonly etag: string | null;             // page-1 ETag (S6)
  readonly lastFullAt: IsoDateTime | null;
  readonly lastSuccessAt: IsoDateTime | null;
  readonly lastError: { readonly code: string; readonly message: string; readonly at: IsoDateTime } | null;
}

interface ExportFile {
  readonly format: 'repo-organizer-export';
  readonly schemaVersion: 2;               // v2 (2026-11-02): links (FR-17), folder tree (FR-18), saved repos (FR-19)
                                           // import migration: v1 -> links, savedRepos, importBatches = []; missing parentId -> null
  readonly exportedAt: IsoDateTime;
  readonly appVersion: string;
  readonly repoRefs: readonly { readonly id: number; readonly nodeId: string; readonly fullName: string }[];
  readonly tags: readonly Tag[];
  readonly repoTags: readonly RepoTag[];
  readonly notes: readonly Note[];
  readonly followUps: readonly FollowUp[];
  readonly folders: readonly Folder[];
  readonly folderItems: readonly FolderItem[];
  readonly links: readonly Link[];         // v2 (FR-17)
  readonly savedRepos: readonly SavedRepo[];       // v2 (FR-19)
  readonly importBatches: readonly ImportBatch[]; // v2 (FR-19)
  // never included: token, settings, undo log, Lists outbox, GitHub metadata beyond repoRefs
}

// Phase 6 / Phase 9 (shape only)
interface UndoEntry { readonly id: string; readonly createdAt: IsoDateTime; readonly label: string; readonly inverse: readonly EntityPatch[] }
interface ListsOutboxItem {
  readonly id: string; readonly runId: string;
  readonly kind: 'createList' | 'updateList' | 'setItemLists' | 'deleteList';
  readonly payload: unknown;               // Zod-validated per kind
  readonly status: 'pending' | 'sent' | 'verified' | 'failed';
  readonly attempts: number;
}
```

`RepoView` הוא join בזיכרון של `Repo` עם התגים, ההערה, תאריך המעקב, מצב השמירה (`sources.saved` ו-`savedAt` מ-`SavedRepo`, FR-19), התיקיות שלו (כולל תיקיות האב שלהן בעץ, FR-18) ומספר הקישורים שלו, יחד עם הכותרות וה-hosts של הקישורים לחיפוש (FR-17). הוא נבנה ב-`src/features/search/repo-view.ts` ולא נשמר במסד. החיפוש, הסינון והמיון רצים עליו כפונקציות טהורות.

**קישורים (FR-17):**
- כל קישור הוא רשומה נפרדת עם `SyncMeta`, ולא מערך בתוך רשומה של הריפו. כך LWW לכל רשומה ב-Gist sync לא מאבד הוספות מקבילות משני מכשירים (3.7, D39).
- לכל קישור יש בעלים אחד: ריפו (`repoId`, ה-`id` של REST) או תיקייה בכל רמה (`folderId`). Zod מוודא שבדיוק אחד מהם מוגדר.
- עד 50 קישורים פעילים לכל בעלים, ו-URL שכבר קיים אצל אותו בעלים נדחה.
- סדר: הזזה כותבת רשומה אחת בלבד, עם `position` חדש באמצע בין השכנים. כשהמרווח קטן מדי, הסדר של הבעלים מנורמל מחדש (עד 50 רשומות). בשוויון קובעים `createdAt` ואז `id`.
- הסוג (Drive, צ'אט AI וכו') לא נשמר. הוא נגזר בזמן התצוגה מה-hostname (D38).
- מחיקת תיקייה מעבירה ל-tombstone רק את הקישורים שלה; הקישורים של תת-התיקיות שלה נשארים איתן. ריפו `gone` שומר את הקישורים שלו, כמו הערות, והם נחשבים נתוני משתמש בכלל הניקוי של 3.5.
- קישורי תיקייה לא נכתבים ל-GitHub Lists: לרשימה יש רק שם ותיאור.

**עץ תיקיות (FR-18):**
- `parentId` הוא `null` בתיקייה ברמה העליונה (רמה 1), ו-`position` קובע את הסדר בין תיקיות אחיות, כמו ב-`Link`. `position` מחליף את `sortOrder`, שהיה הסדר ברשימה השטוחה.
- אינווריאנטים, שנאכפים ב-Zod ובבדיקת domain ב-`folder-tree.ts`: אין מעגלים; עומק של עד 4 רמות (D41); שם ייחודי רק בין תיקיות אחיות, אחרי trim, NFC והשוואה בלי תלות ברישיות (כמו `tag-normalize`).
- "העברה אל…" מציעה רק יעדים חוקיים: לא התיקייה עצמה, לא צאצא שלה, ולא יעד שבו הרמה של היעד ועוד מספר הרמות בתת-העץ עוברים את 4. התנגשות שם עם האחיות החדשות נדחית עם הודעה.
- מחיקה (D42): תת-התיקיות הישירות עולות רמה אחת, יחד עם תת-העצים שלהן. ה-`folderItems` והקישורים של התיקייה שנמחקה הופכים ל-tombstone, וריפוזיטוריז לא נמחקים. כשהעלייה יוצרת התנגשות שם, התיקייה שעלתה מקבלת את הסיומת " (2)".
- סינון לפי תיקייה כולל את כל הצאצאים שלה, והמונים סופרים ריפוזיטוריז ייחודיים בתת-העץ (D43). העץ נבנה בזיכרון מכל התיקיות.
- `repairTree` (פונקציה טהורה ב-`folder-tree.ts`) מתקנת את העץ אחרי מיזוג ב-Gist (3.7) ובייבוא במצב merge. קובץ ייבוא שהעץ בו עצמו לא תקין נדחה.

**שמורים בתוסף (FR-19):**
- מצב השמירה הוא נתון משתמש, ולכן הוא רשומה נפרדת (`SavedRepo`, עם `SyncMeta`) ולא שדה ב-`Repo`. כך הסנכרון של GitHub, שכותב רק ל-`repos`, לא מוחק שמירה, והשמירה עוברת ב-Gist כמו שאר הרשומות. ב-`RepoView` היא מופיעה כ-`sources.saved` ו-`savedAt`.
- ה-metadata של ריפו שמור נשמר ב-`repos` כמו של כל ריפו, ושני השדות `sources.starred` ו-`sources.owned` בו `false` (הרענון ב-3.5).
- מעברים: סימון בכוכב מעביר את ה-`SavedRepo` ל-tombstone; unstar מתוך התוסף עם "להשאיר כשמור בתוסף" (D49) יוצר `SavedRepo`; ריפו `gone` שעדיין קיים ב-GitHub אפשר לשמור מחדש.
- `ImportBatch` מתעד ייבוא אחד מדף בעלים: הפעולה והסטטוס של כל ריפו (להמשך אחרי הפסקה) והתיקיות שנוצרו (ל-undo). batch שהושלם נמחק אחרי 90 יום, כמו tombstones.

**אילו שדות GitHub נשמרים ואילו לא:**

| שדה REST | נשמר? | סיבה |
|---|---|---|
| `id` | כן | מפתח ראשי [הנחה — לאימות: A8] |
| `node_id` | כן | משמש כ-`itemId` במוטציות של Lists [הנחה — לאימות: A4] |
| `full_name`, `owner.login`, `html_url` | כן | תצוגה, קישורים והתאמה ל-DOM |
| `description`, `topics`, `language` | כן | חיפוש, פילטרים והצעות תגים [GNF Q3] |
| `stargazers_count`, `created_at`, `pushed_at` | כן | מיון |
| `fork`, `archived`, `private` | כן | פילטרים |
| `starred_at` (מהעטיפה של star+json) | כן | מיון, ותצוגה בהזרקות [דוח §1] |
| `updated_at`, `visibility` | לא | `pushed_at` מספיק לפעילות; `isPrivate` נגזר מ-`private` |
| `parent`, `source` | לא (בגרסה 1) | כנראה לא מוחזרים בתשובות של רשימה [הנחה — לאימות: A5] |
| `has_downloads` ושאר שדות `has_*` | לא | `has_downloads` הוסר בגרסת ה-API `2026-03-10` [GNF Q3] |
| `permissions`, שאר שדות `owner`, כל `*_url` חוץ מ-`html_url`, `size`, `watchers_count`, `forks_count`, `open_issues_count`, `default_branch`, `license`, `homepage`, `is_template`, `mirror_url` | לא | מזעור נפח, פרטיות וסכמת Zod צרה |

(2026-11-08, סבב 3, D57) `ForkStatus`, בטבלה `forkStatus` (v7): לכל fork של המשתמש – `repoId`, `fullName`, `parentFullName` ו-`parentKey` (באותיות קטנות, כדי שדף ה-upstream ימצא את ה-fork), `state` (`identical`, `ahead`, `behind`, `diverged`, או null כש-GitHub לא יכול להשוות), `aheadBy`, `behindBy` ו-`checkedAt`. נתון שנגזר מ-GitHub, כמו `ListSnapshot`: בלי SyncMeta, לא נכנס לייצוא ול-Gist, ולכן סכמת הייצוא לא השתנתה וקבצים ישנים נכנסים כמו קודם. ב-`RepoView` הוא `forkStatus`, עם זמן הבדיקה.

### 3.4 פריסת אחסון

**IndexedDB, מסד `repo-organizer` (Dexie):**

| טבלה | מפתח | אינדקסים | גרסה / שלב |
|---|---|---|---|
| `repos` | `id` | `fullName`, `nodeId` | v1 / P2 |
| `syncState` | `key` | – | v1 / P2 |
| `meta` | `key` | – (`deviceId`, מידע על הסכמה) | v1 / P2 |
| `tags` | `id` | `&normalized` (ייחודי) | v2 / P3 |
| `repoTags` | `[repoId+tagId]` | `repoId`, `tagId` | v2 / P3 |
| `notes` | `repoId` | `updatedAt` | v2 / P3 |
| `backups` | `id` | `createdAt` (3 האחרונים) | v2 / P3 |
| `links` | `id` | `repoId`, `folderId`, `updatedAt` | v2 / P3 (בעלים מסוג תיקייה: P4) |
| `savedRepos` | `repoId` | `updatedAt` | v2 / P3 |
| `importBatches` | `id` | `createdAt` | v2 / P3 (בשימוש מ-P7) |
| `folders` | `id` | – | v3 / P4 |
| `folderItems` | `[folderId+repoId]` | `folderId`, `repoId` | v3 / P4 |
| `listsSnapshot` | `listId` | – | v3 / P4 |
| `followUps` | `repoId` | `nextFireAt` | v4 / P5 |
| `undoLog` | `id` | `createdAt` | v5 / P6 |
| `noteVersions` | `repoId` | `savedAt` | v6 / P7 (סקירת אבטחה M3) |
| `forkStatus` | `repoId` | `checkedAt`, `parentKey` | v7 / P7 סבב 3 (D57; סטייה: הוקדם מ-T11.06) |
| `noteConflicts` | `id` | `repoId` | v8 / P8 |
| `listsOutbox`, `listsRuns` | `id` | `status`, `createdAt` / `startedAt` | v9 / P9 |

- ערכים בוליאניים לא מאונדקסים [הנחה — לאימות: A29]. הסינון לפיהם נעשה בזיכרון על `RepoView`.
- כשיוצרים תג בשם של תג שנמחק (tombstone), מחיים את הרשומה הקיימת עם אותו `id` במקום ליצור חדשה. כך האינדקס הייחודי על `normalized` נשאר תקין.
- בטבלה `links` האינדקסים `repoId` ו-`folderId` דלילים: ברשומה מוגדר רק אחד מהם, וערך `null` לא נכנס לאינדקס [הנחה — לאימות: A29]. הטבלה נוספת ל-v2 לפני שהגרסה שוחררה, ולכן אין צורך בגרסה חדשה.
- אין אינדקס על `parentId` ב-`folders`: העץ (מאות תיקיות לכל היותר) נבנה בזיכרון.
- `savedRepos` ו-`importBatches` נוספות ל-v2 לפני שהגרסה שוחררה, כמו `links`. `importBatches` נשארת ריקה עד P7, כדי ש-P7 לא יצטרך גרסת Dexie חדשה ו-v6 ו-v7 לא ישתנו. (סטייה: תיקון M3 של סקירת האבטחה מ-2026-11-03 הוסיף ב-P7 את `noteVersions` כ-v6 – ההערה שלפני רצף עריכות מדף של github.com, מצב של המכשיר בלי SyncMeta, שלא נכנס לייצוא ול-Gist ונמחק אחרי 14 יום. לכן `noteConflicts` של P8 עובר ל-v7, והטבלאות של P9 ל-v8; אף אחת מהן לא נבנתה עדיין.) (2026-11-08, סבב 3: `forkStatus` נוספה כ-v7, טבלה חדשה בלבד, כך שכל שורה של v6 נשארת כמו שהיא; בדיקת מיגרציה פותחת מסד v6 עם שורה בכל טבלה ובודקת שכולן נשארו. לכן `noteConflicts` עובר ל-v8 וטבלאות P9 ל-v9.)

**`chrome.storage.local` (מצב קל; כל קריאה עוברת Zod, ובכשל חוזרים לברירות המחדל ונרשמת רשומת אבחון):**

| מפתח | תוכן |
|---|---|
| `auth.token` | הטוקן הראשי, מוסתר (סעיף 3.10) |
| `auth.listsToken` | טוקן אופציונלי ל-Lists (תלוי ב-G1) |
| `auth.profile` | `{ login, verifiedAt, canReadPrivate, canWriteStars, canGists, canLists }` |
| `settings.v1` | שפה, ערכת נושא (D51), מצב תצוגה (D52), תדירויות סנכרון, תזכורות, מתגי הזרקה, Gist, Lists, ספי auto-tag |
| `sync.progress`, `sync.lock` | התקדמות הסנכרון, ונעילת fallback `{ owner, runId, expiresAt }` |
| `throttle.writes` | token bucket מתמיד ומשותף לכל הכתיבות ל-GitHub: כוכבים ו-unstar (מ-P7) ו-Lists (P9). היה `throttle.lists` |
| `ui.lastQuery`, `inject.diagnostics`, `backup.lastExportAt` | מצב הלוח האחרון, סטטוס ההזרקה לכל משטח, תאריך הייצוא האחרון |
| `ui.collapsedFolders` | אילו תיקיות מקופלות בעץ שבסרגל הצד (FR-18). מצב UI של המכשיר, לא נכנס לייצוא ול-Gist |
| `capture.pending` | פריט ממתין מתפריט ההקשר (FR-17, P7): `{ url, title, stripped, expiresAt }`, אחרי Zod. נמחק בקריאה הראשונה או אחרי 2 דקות. (סטייה: לפי M2 של סקירת האבטחה מ-2026-11-03, נשמר ב-`chrome.storage.session` – בזיכרון, נמחק כשהדפדפן נסגר, וב-Chrome לא נגיש ל-content scripts כברירת מחדל; רק בדפדפן בלי `storage.session` הוא כאן, ונמחק בכל הפעלה ועדכון. `expiresAt` רחוק מ-2 דקות נדחה.) |
| `crypto.obfuscationKey` | מפתח ההסתרה של הטוקן (הוא לא סוד – ראו סעיף 3.10) |

- `chrome.storage.sync` לא בשימוש בכלל [דוח §6].
- **מדיניות ולידציה:**
  - נתונים נכנסים (GitHub, קובץ ייבוא, Gist, הודעות, `storage.local`) תמיד עוברים Zod.
  - IndexedDB מקבל כתיבות רק דרך stores שמאמתים בזמן הכתיבה. לכן קריאה רגילה ממנו לא מאומתת שוב, מטעמי ביצועים.
  - אימות מלא רץ אחרי כל מיגרציה של המסד.

### 3.5 מודל סנכרון הקורפוס

- **עקרונות:**
  - נתיב ברירת המחדל הוא REST עם pagination לפי ה-Link header, כי הדגל `isOverLimit` ב-GraphQL לא מתועד [דוח §6], [GNF Q3].
  - `per_page=100`.
  - בקשות סדרתיות בלבד, הרחק מהמגבלות של 100 בקשות מקבילות ו-900 נקודות לדקה [GNF Q10].
  - כותרות: `Authorization: Bearer <token>`, `X-GitHub-Api-Version: 2026-03-10` [GNF Q3], ובכוכבים גם `Accept: application/vnd.github.star+json` [GNF Q3].
- **כוכבים, סנכרון מלא (reconcile):**
  - הבקשה היא `GET /user/starred?sort=created&direction=desc&per_page=100`, עד שה-Link header נגמר.
  - כל עמוד נכתב בטרנזקציה אחת של Dexie: upsert של שדות GitHub בלבד, ו-`seen.starredRunId = runId`.
  - אחרי כל עמוד נשמר `nextUrl` ב-`syncState` כנקודת ביקורת.
  - הסרות מסומנות רק בסוף ריצה שלמה: לרשומה עם `sources.starred` ו-`seen.starredRunId !== runId` מוגדרים `sources.starred = false` ו-`starredAt = null`. אם הריפו גם לא בבעלות ולא שמור בתוסף (FR-19), הוא מסומן `gone`.
  - ריצה שנקטעה לא מסמנת אף הסרה.
  - עד 20 הסרות "חשודות" בריצה מאומתות מול `GET /user/starred/{owner}/{repo}` (204/404) [GNF Q3]. זה מגן מהסטת עמודים כשהמשתמש מסיר כוכב באמצע ריצה.
- **כוכבים, סנכרון אינקרמנטלי:**
  - קוראים את עמוד 1, עם `If-None-Match` אם S6 יאשר ש-304 זול [הנחה — לאימות: A6].
  - עוצרים כשמגיעים ל-`starred_at` ≤ `highWaterMark`.
  - הסנכרון הזה מגלה כוכבים חדשים בלבד. שינויי metadata והסרות נתפסים ב-reconcile.
- **ריפוזיטוריז בבעלות:**
  - הבקשה היא `GET /user/repos?affiliation=owner&visibility=all&sort=pushed&direction=desc&per_page=100`.
  - אסור לשלב `type` עם `affiliation` או `visibility`, כי GitHub מחזירה 422 [GNF Q6].
  - בדרך כלל אלה עמודים בודדים, ולכן reconcile מלא רץ בכל פעם.
  - הפרמטר `since` [GNF Q6] ישמש כאופטימיזציה רק אם S6 יאשר את משמעותו [הנחה — לאימות: A7].
- **שמורים בתוסף (FR-19):**
  - אין להם רשימה ב-GitHub, ולכן ה-reconcile של הכוכבים ושל הבעלות לא מסמן ריפו שמור כ-`gone` רק כי הוא חסר ברשימות שלהם.
  - רענון ה-metadata: GraphQL `nodes(ids:)` לפי `nodeId`, עד 100 ריפוזיטוריז לבקשה, עם השדות של 3.3 בלבד ו-Zod על התשובה. אם G6 יראה ש-`node_id` חסר – aliases של `repository(owner:, name:)` לפי `fullName`. הרענון רץ יחד עם ה-reconcile המלא (D16).
  - תקציב: N שמורים = N/100 בקשות (מעוגל למעלה), בערך נקודה אחת לבקשה [הנחה — לאימות: A41]. העלות נמדדת ב-`rateLimit { cost remaining }`.
  - רק `null` לריפו מסוים (נמחק, הפך לפרטי או שאין אליו גישה) מסמן `gone` עם `goneAt`, ונתוני המשתמש נשמרים (FR-02). שגיאת רשת, rate limit או HTTP 200 עם `errors` כללי לא משנים כלום, כמו ריצה שנקטעה.
  - אחרי `PUT` מוצלח לריפו שמור, ה-`SavedRepo` הופך ל-tombstone, והסנכרון האינקרמנטלי הבא מביא את `starred_at`.
  - ייבוא מדף בעלים (P7): הסוג נקבע מ-`GET /users/{owner}` (השדה `type`), והרשימה באה מ-`GET /orgs/{org}/repos` או `GET /users/{user}/repos` (`per_page=100`, Link pagination, Zod) [הנחה — לאימות: A40]. השורות שנבחרו נכתבות ל-`repos` דרך אותו upsert של הסנכרון.
- **תדירות [ברירת מחדל]:**
  - סנכרון אינקרמנטלי של כוכבים כל 6 שעות ובכל פתיחה של הלוח.
  - reconcile מלא לכל המקורות (כוכבים ובעלות, ומ-FR-19 גם רענון השמורים) בהפעלת הדפדפן (אם עברו לפחות 12 שעות מהקודם), ופעם ביום.
  - כפתור "סנכרן עכשיו".
  - העלות לחשבון של 5,000 פריטים היא בערך אחוז אחד מהתקציב השעתי [דוח §1].
- **מחזור החיים של service worker:**
  - הנעילה היא `navigator.locks.request('corpus-sync', { ifAvailable: true })` [הנחה — לאימות: A19], עם fallback ל-`sync.lock` עם TTL.
  - בזמן ריצה פעילה, alarm בשם `sync:resume` רץ כל דקה וממשיך מ-`nextUrl` אם ה-SW נהרג.
  - נקודת ביקורת שגילה מעל 60 דקות נזנחת, ומתחילה ריצה חדשה.
- **שגיאות:**
  - 401: כל הסנכרונים נעצרים ומוצג באנר "הטוקן לא תקף". הנתונים המקומיים נשמרים.
  - 403 או 429 עם `x-ratelimit-remaining: 0`: ממתינים עד `x-ratelimit-reset` [GNF Q10].
  - secondary rate limit: ממתינים לפי `retry-after` [הנחה — לאימות: A28], או 1, 2 ו-4 דקות.
  - שגיאת רשת: ניסיון חוזר ב-alarm הבא.
  - כשל Zod ברשומה בודדת: הרשומה מדולגת ונרשמת באבחון, בלי להפיל את כל העמוד.
- **ניקוי [ברירת מחדל]:** ריפו `gone` בלי נתוני משתמש נמחק אחרי 30 יום. ריפו `gone` עם נתונים נשמר לתמיד ומופיע בפילטר `gone`.
- **שינוי שם:** ה-`id` נשאר, ורק `fullName` מתעדכן [הנחה — לאימות: A8].

### 3.6 מודל תזכורות

- **alarms:**
  - alarm סורק יחיד, `followups:check`, עם `periodInMinutes: 15` [ברירת מחדל].
  - alarm חד-פעמי, `followups:next`, ל-`nextFireAt` הקרוב ביותר, בשביל דיוק.
  - אין alarm לכל ריפו, כדי לא להיתקל במגבלות כמות [הנחה — לאימות: A32].
- **אחרי הפעלה מחדש:**
  - `ensureAlarms()` נקרא ב-`runtime.onStartup` וב-`runtime.onInstalled`. השמירה של alarms בין הפעלות של הדפדפן לא מובטחת [הנחה — לאימות: A1]. הבריף מניח שהם שורדים, והתכנון לא מסתמך על זה.
  - בכל הפעלה רצה בדיקת catch-up: כל פריט עם `nextFireAt ≤ now` ו-`lastNotifiedAt < nextFireAt`.
- **התראות:**
  - עד 3 פריטים – התראה לכל פריט. יותר – התראת סיכום אחת. לחיצה פותחת את `dashboard.html#/due`.
  - כפתורי snooze בהתראה רק ב-Chromium [הנחה — לאימות: A17]. ה-snooze המלא נמצא בלוח.
- **הרשאות ו-badge:**
  - ההרשאה `notifications` אופציונלית ומתבקשת רק כשהמשתמש מפעיל תזכורות [הנחה — לאימות: A26].
  - בלי ההרשאה מוצג רק badge (`action.setBadgeText`) עם מספר הפריטים שזמנם עבר.
  - יש תקדים טכני: `alarms` והתראות בשימוש ב-NoteBar, ב-Marktodo וב-Github Sidebar [דוח §6], [BE KQ6].
- **מגבלה מוצהרת:** התזכורות פועלות רק כשהדפדפן רץ. מי שרוצה push לנייד יקבל אותו דרך ייצוא ל-ICS, ל-Raindrop או ל-Todoist (later) [דוח §6].
- **זמנים:** נשמרים ב-UTC. בחירות מהירות כמו "מחר ב-09:00" מחושבות בשעון המקומי עם date-fns, ויש בדיקות למעברי שעון קיץ.

### 3.7 מודל קונפליקטים ל-Gist sync

- **מבנה:** Gist סודי אחד עם הקובץ `repo-organizer.sync.json`. אם S7 יראה בעיית גודל או `truncated`, הקובץ יפוצל לפי ישות [הנחה — לאימות: A12].
- **תוכן:**
  - כל הישויות של `ExportFile`, כולל tombstones, ועוד `devices: { [deviceId]: { lastSyncedAt } }`.
  - לא נכללים: הטוקן, ההגדרות, metadata של GitHub, יומן ה-undo וה-outbox.
  - ב-`repoRefs` של ריפוזיטוריז פרטיים לא נשמר `fullName`. המכשיר השני ממפה אותם לפי `id` אחרי הסנכרון שלו.
- **אלגוריתם:**
  - pull (`GET /gists/{id}`) → מיזוג בפונקציה טהורה → push (`PATCH /gists/{id}`) → קריאה חוזרת ואימות של `updated_at` [הנחה — לאימות: A12].
  - אם ה-Gist השתנה בין ה-pull ל-push, המיזוג רץ שוב, עד 3 פעמים.
  - לפני כל מיזוג נשמר גיבוי מקומי.
- **כלל המיזוג:** last-write-wins לכל רשומה לפי `(updatedAt, deviceId)`.
  - מחיקה היא tombstone שמשתתף ב-LWW כמו כל עדכון.
  - קבוצות (`repoTags`, `folderItems`) הן רשומות עם tombstone לכל איבר. כך הוספה במכשיר אחד והסרה במכשיר אחר מתמזגות נכון.
  - לא בוחרים ב-LWW לכל הקובץ, כי אז עריכה במכשיר אחד מוחקת עריכה במכשיר השני.
  - קישורים (FR-17) הם רשומות נפרדות עם tombstone, כמו איברי הקבוצות: הוספות מקבילות לאותו ריפו משני מכשירים נשמרות שתיהן, ועריכת כותרת מול הסרה מוכרעת ב-LWW. אותו URL אצל אותו בעלים משני מכשירים: ה-`id` הקטן לקסיקוגרפית נשאר, והשני הופך ל-tombstone. מיזוג לא מוחק קישורים בגלל תקרת ה-50; כשהיא נחצית, רק ההוספה המקומית נחסמת.
- **הערות:** אם שני הצדדים שינו את אותה הערה מאז הסנכרון האחרון, הגרסה החדשה יותר מנצחת לפי LWW. הגרסה המפסידה נשמרת ב-`noteConflicts`, ומסומנת בממשק למיזוג ידני. טקסט לא נמחק בשקט.
- **תג כפול:** אם אותו `normalized` נוצר בשני מכשירים, ה-`id` הקטן לקסיקוגרפית נשאר. ה-`repoTags` ממופים אליו, והתג השני הופך ל-tombstone. תיקיות כפולות בשם תחת אותו הורה (FR-18) מתמזגות רק אם אף אחת מהן לא ממופה ל-List, והריפוזיטוריז, הקישורים ותת-התיקיות של התיקייה שמתמזגת עוברים לתיקייה שנשארת (התנגשות בין תת-התיקיות נפתרת באותו כלל); אחרת לשנייה מוסיפים את הסיומת " (2)".
- **עץ תיקיות (FR-18):** העברות מקבילות בשני מכשירים יכולות ליצור מעגל או לחרוג מעומק 4, ומחיקה מקבילה יכולה להשאיר תיקייה יתומה. אחרי כל מיזוג רץ `repairTree`, פונקציה טהורה ודטרמיניסטית:
  - יתומה: תיקייה שתיקיית האב שלה הפכה ל-tombstone, או חסרה, עוברת לרמה העליונה.
  - מעגל: התיקייה שעודכנה אחרונה במעגל (לפי `(updatedAt, deviceId)`) עוברת לרמה העליונה.
  - עומק: תיקייה שנמצאת ברמה 5 עוברת, עם תת-העץ שלה, לרמה העליונה.
  - הכללים רצים בסדר הזה וחוזרים עד שהעץ תקין. כל תיקון נרשם באבחון ומוצג פעם אחת בהודעה. התיקון הוא עדכון רגיל עם חותמת, ולכן שני מכשירים שתיקנו במקביל מתכנסים ב-LWW לאותו עץ.
- **שמורים וייבוא (FR-19):** `SavedRepo` ו-`ImportBatch` מסתנכרנים כמו שאר הרשומות. ב-payload, `fullName` של ריפו שמור פרטי מושמט, כמו ב-`repoRefs`. מכשיר שמקבל `SavedRepo` לריפו שאין לו ב-`repos` מביא את ה-metadata ברענון הבא. כתיבות הכוכב הממתינות של batch רצות רק במכשיר המקור (`originDeviceId`), ו-undo זמין רק כשאין פריטים ממתינים. לכן לרשומה יש כותב יחיד בכל רגע, ו-LWW על הרשומה כולה בטוח.
- **שעון:**
  - `updatedAt = max(now, lastKnownUpdatedAt + 1ms)`, כהגנה מסטיית שעון קטנה.
  - סטייה גדולה מוצגת כאזהרה.
  - tombstones נמחקים אחרי 90 יום, ורק אם כל המכשירים המוכרים סונכרנו אחרי המחיקה.
- **טריגרים:** debounce של 30 שניות אחרי שינוי מקומי (Remu השתמש בהשהיה של 6 שניות [BE ראיות]), alarm שעתי, והפעלת הדפדפן.
- **פרטיות:** Gist סודי אינו פרטי – כל מי שמחזיק ב-URL יכול לקרוא אותו [הנחה — לאימות: A11]. הממשק מזהיר מזה במפורש. הצפנה בסיסמה – later. הקישורים (FR-17) נכנסים ל-payload כמו הערות, והאזהרה מזכירה במפורש קישורי שיתוף ש"כל מי שיש לו את הקישור" יכול לפתוח (R24).

### 3.8 מודל ה-write-back ל-GitHub Lists

- **הרקע:**
  - `UserList` והמוטציות `createUserList`, `updateUserList`, `deleteUserList` ו-`updateUserListsForItem` קיימים מאז 2023-11-30 [דוח §1], [GNF Q2].
  - `listIds` הוא הסט המלא (replace-all) [דוח §1].
  - אין מיפוי מריפו לרשימות שלו, ולכן צריך למנות `lists → items` [דוח §1], [GNF Q2].
  - המגבלות: עד 32 רשימות, שם של עד 32 תווים, תיאור של עד 160 תווים, ודגל `isPrivate` [דוח §1].
  - Lists עדיין מסומנות "public preview" [דוח §1].
- **מיפוי:**
  - תיקייה ↔ רשימה ביחס 1:1, ורק לתיקיות שהמשתמש בחר (opt-in).
  - "רשימה מנוהלת" היא רשימה שתיקייה מצביעה עליה. כל שאר הרשימות "לא מנוהלות", והתוסף לא נוגע לעולם בחברות בהן.
- **תת-תיקיות (FR-18, D44):**
  - Lists שטוחות. תיקייה ממופה נכתבת לרשימה אחת יחד עם כל הצאצאים שלה: הסט הרצוי הוא הריפוזיטוריז הייחודיים בכל תת-העץ.
  - תת-תיקייה לא ממופה בנפרד, אלא אם המשתמש בחר בה במפורש כתיקייה ממופה משלה. כל בחירה כזו צורכת רשימה מתוך 32.
  - הכללים של "אילו פריטים נכתבים" ושל "פרטיות" נבדקים לכל ריפו בתת-העץ. למשל, ריפו פרטי בתת-תיקייה לא נכתב לרשימה ציבורית.
  - ייבוא Lists קיימות (P4) יוצר תיקיות ברמה העליונה.
  - ההיררכיה לא עוברת ל-GitHub. היא נשמרת בתוסף, בייצוא ה-JSON וב-Gist (R27).
- **תקציב:**
  - מספר הרשימות הפנויות הוא `32 − (לא מנוהלות) − (מנוהלות)`. בממשק מוצג מונה "X/32", ומיפוי מעבר לתקציב חסום.
  - תיקייה יכולה גם "לאמץ" רשימה קיימת: קודם הפריטים של הרשימה נכנסים לתיקייה, ורק אחר כך הרשימה נעשית מנוהלת. כך הדחיפה הראשונה לא מוחקת פריטים.
- **שם ותיאור:** לכל רשימה יש שם GitHub נפרד, שמאומת לעד 32 תווים ולייחודיות. התיאור מוגבל ל-160 תווים.
  - (2026-11-08, סקירת האבטחה הסופית LOW-7) ה-write-back לעולם לא שולח את `Folder.description`: זו הערה פרטית של עד 20,000 תווים, וייבוא ה-Lists (P4) ממלא אותה מהתיאור של הרשימה. התיאור של רשימה ממופה יישמר בשדה משלו, `githubList.description` (עד 160 תווים), שנוסף ב-P9 יחד עם המיפוי; הוא לא נוסף עכשיו, כי אין עדיין write-back ושינוי הסכמה של התיקייה והייצוא לא זול.
- **פרטיות:**
  - רשימות חדשות נוצרות עם `isPrivate: true` כברירת מחדל.
  - הממשק מזהיר שהכוכבים עצמם נשארים ציבוריים, ושריפו ברשימה פרטית עדיין מופיע בעמוד הכוכבים הציבורי [דוח §1].
  - לא ידוע אם ריפו פרטי ברשימה ציבורית חושף את קיומו [הנחה — לאימות: A13]. לכן ריפו פרטי לעולם לא נכתב לרשימה ציבורית.
- **אילו פריטים נכתבים:**
  - כברירת מחדל נכתבים רק ריפוזיטוריז שבכוכב.
  - ריפוזיטוריז בבעלות שאינם בכוכב מוחרגים עד שתתקבל תשובה ל-S2. ה-UI של GitHub מסמן בכוכב כל ריפו שמוסיפים לרשימה [דוח §1]. אם גם המוטציה עושה את זה, כתיבתם תסמן את הריפוזיטוריז של המשתמש בכוכב, באופן ציבורי.
  - אחרי S2 אפשר יהיה להפעיל אותם ב-opt-in מפורש עם אזהרה.
  - ריפו ששמור בתוסף (FR-19) לא נכתב לעולם, גם לא ב-opt-in: המשתמש בחר לא לסמן אותו בכוכב, וכתיבה לרשימה עלולה לסמן אותו (S2). הוא מדולג עם הערה גלויה ב-preview, שמציעה לסמן אותו בכוכב (באישור, דרך ה-throttle המשותף).
- **זרימה:**
  1. קריאה טרייה של כל הרשימות והפריטים (100 לעמוד), ובניית `Map<nodeId, Set<listId>>`.
  2. זיהוי drift: פריטים שנוספו או הוסרו ב-UI של GitHub מאז הדחיפה האחרונה. ברירת המחדל היא לאמץ אותם: ריפו שנוסף ב-GitHub נכנס לתיקייה הממופה עצמה (לא לתת-תיקייה), וריפו שהוסר ב-GitHub יוצא ממנה. ריפו שהוסר ב-GitHub אבל נמצא בתת-תיקייה מוצג ב-preview, והמשתמש בוחר אם להסיר אותו מתת-העץ או להחזיר אותו לרשימה (FR-18).
  3. תכנון בפונקציה טהורה. לכל פריט שהסט המנוהל שלו השתנה, `listIds = (רשימות נוכחיות − מנוהלות) ∪ (מנוהלות רצויות)`.
  4. dry-run: תצוגה מקדימה של רשימות שייווצרו, ריפוזיטוריז שישתנו, drift ואזהרות. כותבים רק אחרי אישור, כמו ב-catuscio [דוח §3].
  5. snapshot מלא של החברות לפני הריצה, שאפשר לייצא ולשחזר ממנו (כמו הגיבוי של armanckeser [דוח §3]).
  6. ביצוע דרך outbox מתמיד ב-IndexedDB, עם throttle.
  7. אימות בקריאה חוזרת, כי תשובה מוצלחת מה-API אינה הוכחה שהשינוי בוצע (SanHsien [דוח §3]).
- **throttle:**
  - ברירת מחדל שמרנית עד ש-S3 יוכרע: לכל היותר מוטציה אחת לשנייה, 60 לדקה ו-450 לשעה. זה מתחת למגבלת ה-content-creating של בערך 80 לדקה ו-500 לשעה [GNF Q10], [דוח §6].
  - ה-token bucket נשמר ב-`storage.local` (`throttle.writes`) ושורד הפעלה מחדש, וה-batches מונעים על ידי alarms. ה-bucket נוצר ב-P7 (`github-api/write-throttle.ts`) ומשותף לכל הכתיבות ל-GitHub – כוכבים מייבוא (FR-19), ה-unstar של P6 ו-Lists – כדי שהן לא יצטברו מעבר לתקציב.
  - המשמעות: דחיפה ראשונה של 1,000 פריטים לוקחת בערך 2.2 שעות. הממשק מציג הערכת זמן.
- **הרשאות:** תלוי ב-S1. אם טוקן fine-grained נדחה, יש משבצת טוקן שנייה, אופציונלית: טוקן classic עם scope `user`, שמשמש רק למוטציות של Lists. הבסיס: yutkat [דוח §1], ו-gh-starlist שדורש `gh auth refresh -s user` [דוח §3].
- **ביטול מיפוי:** כברירת מחדל הרשימה נשארת ב-GitHub ורק המיפוי מוסר. מחיקה רק עם סימון מפורש ואישור.
- **פילטר "לא באף רשימה":** נגזר מאינדקס החברות. זו בקשה עם 36 הצבעות [דוח §5].

### 3.9 הרשאות: manifest וטוקן

```ts
// wxt.config.ts -- illustrative only
export default defineConfig({
  srcDir: 'src',
  manifestVersion: 3,                                  // all browsers, incl. Firefox (A24)
  manifest: {
    name: '__MSG_extName__',
    default_locale: 'en',
    permissions: ['storage', 'unlimitedStorage', 'alarms'],
    optional_permissions: ['notifications'],           // requested when reminders are enabled (P5)
    host_permissions: ['https://api.github.com/*'],    // REST, GraphQL, Gists
    // P7: content script entrypoint adds matches ['https://github.com/*']
    // P7 (FR-17): permissions += ['activeTab', 'contextMenus']; the popup entrypoint sets action.default_popup (D12, D40)
    // FR-17 adds no host permission: link targets are never fetched
    // P1 (D54): content_security_policy.extension_pages adds font-src 'self' -- fonts ship in the package, never fetched
    // no web_accessible_resources: the injected UI uses GitHub's font and Shadow DOM styles (D53)
    // P11 only: optional_host_permissions: ['https://api.raindrop.io/*', 'https://api.todoist.com/*']
    // P10: browser_specific_settings: { gecko: { id: 'repo-organizer@example.invalid' } }
  },
});
```

| הרשאת manifest | למה | שלב |
|---|---|---|
| `storage` | `chrome.storage.local` | P1 |
| `unlimitedStorage` | מרווח quota ל-IndexedDB והגנה מפינוי [הנחה — לאימות: A14] | P2 |
| `alarms` | סנכרון, המשך ריצה, תזכורות, Gist, outbox והמשך ייבוא | P2 |
| `notifications` (אופציונלית) | התראות תזכורת; בלעדיה מוצג רק badge | P5 |
| `https://api.github.com/*` | כל הקריאות ל-GitHub | P2 |
| content script על `https://github.com/*` | הזרקות | P7 |
| `activeTab` | קריאת ה-URL והכותרת של הלשונית הפעילה בלבד, ורק אחרי לחיצה של המשתמש על האייקון או על פריט בתפריט ההקשר (FR-17). בזכותה אין צורך ב-`tabs` | P7 |
| `contextMenus` | הפריט "שמירה כקישור לריפו…" על דפים ועל קישורים (FR-17). ב-Firefox גם `menus` [הנחה — לאימות: A38] | P7 |
| **לא מבוקשות:** `tabs`, `cookies`, `identity`, `scripting`, `webRequest`, `<all_urls>`, ואף host permission לאתרים שהקישורים מצביעים עליהם | – | – |

ב-Firefox MV3 ייתכן שה-host permissions דורשות הענקה בזמן ריצה. ה-onboarding בודק את זה (T10.03) [הנחה — לאימות: A16].

`activeTab` ו-`contextMenus` לא אמורות להציג אזהרה בהתקנה או בעדכון, ולכן הוספתן ב-P7 לא אמורה להשבית את התוסף עד אישור [הנחה — לאימות: A36]. (עודכן 2026-11-03, סקירת אבטחה L7: ה-content script החדש על `https://github.com/*` מביא בעצמו אזהרה – "קריאה ושינוי של הנתונים שלך ב-github.com" – ולכן עדכון מ-build שלפני P7 יציג אזהרה בכל מקרה. T7.20 משווה שני builds שנבדלים רק ב-`activeTab` וב-`contextMenus`. ה-content script לא רץ ב-`/settings/*`, `/login*`, `/session`, `/sessions/*` (כולל two-factor) ו-`/password_reset*` (`exclude_matches`), ו-`externally_connectable` נעול כחסר בבדיקת ה-build. התבנית `/login*` מחריגה גם דף בעלים ששמו מתחיל ב-`login` (למשל ארגון בשם `loginexample`); אם זה מפריע, אפשר לצמצם ל-`/login`, `/login/*` ו-`/login?*`. ניווט soft מדף אחר לדפים האלה משאיר את הסקריפט רץ, אבל אין בהם משטח (A18).)

FR-19 ו-FR-20 לא מוסיפים הרשאת manifest ולא host permission: כל הקריאות הן ל-`api.github.com`, ו-Starring write נשארת אופציונלית בטוקן.

**הרשאות הטוקן (fine-grained PAT, ההרשאות המינימליות):**

| יכולת | הגדרה בטוקן | שלב | מקור | סטטוס |
|---|---|---|---|---|
| קריאת כוכבים (`GET /user/starred`) | Account permissions → Starring: Read-only | P2 | [דוח §1], [GNF Q3] | מתועד |
| unstar ו-undo שלו (bulk) | Starring: Read and write | P6 | [דוח §1], [GNF Q3] | מתועד; אופציונלי |
| סימון בכוכב מהלוח ומייבוא (FR-19) | Starring: Read and write | P3, P7 | [GNF Q3] | אופציונלי; בלעדיה – שמירה בתוסף בלבד |
| רשימת ריפוזיטוריז ציבוריים של ארגון או משתמש, ורענון השמורים ב-GraphQL (FR-19) | אין צורך בהרשאה נוספת לריפוזיטוריז ציבוריים | P3, P7 | – | [הנחה — לאימות: A40, A41] |
| ריפוזיטוריז בבעלות, ציבוריים ופרטיים (`GET /user/repos`) | Repository access: All repositories + Metadata: Read; אולי גם Contents: Read | P2 | [דוח §6] (לא נבדק במחקר) | תלוי ב-S4 |
| `GET /user` (login, לזיהוי עמוד הפרופיל) | ייתכן שלא דורש הרשאה | P2 | – | [הנחה — לאימות: A22] |
| קריאת Lists | לא ידוע. נבדק רק עם טוקן OAuth classic | P4 | [GNF Q2] | תלוי ב-S1 |
| מוטציות Lists | לא ידוע. כלי אחד מדווח שטוקן fine-grained נדחה ושנדרש classic `user` | P9 | [דוח §1] | תלוי ב-S1 |
| Gist sync | Account permissions → Gists: Read and write (רק אם הסנכרון מופעל) | P8 | BGSM מבקש את זה [דוח §2] | תלוי ב-S7 |
| כתיבת Topics | Administration: write | – | [דוח §1] | לא בתכולה |

### 3.10 מודל אבטחה ופרטיות

- **אחסון הטוקן:**
  - הטוקן נשמר ב-`chrome.storage.local` תחת המפתח `auth.token`, מוסתר ב-AES-GCM עם מפתח שגם הוא נשמר מקומית.
  - **זו הסתרה, לא סוד:** מי שיש לו גישה לפרופיל הדפדפן או לכלי הפיתוח של התוסף יכול לשחזר את הטוקן. ההסתרה מונעת רק חשיפה מקרית, למשל בצילום מסך או בדיבאג של ה-storage.
  - BGSM מתאר את אותו מנגנון כ-"Encrypted" [BE ראיות]. כאן הממשק אומר את האמת במפורש.
- **מזעור נזק:**
  - טוקן fine-grained עם ההרשאות המינימליות שבטבלה 3.9.
  - תאריך תפוגה של עד 90 יום [ברירת מחדל].
  - הממשק מסביר איך לבטל את הטוקן במהירות.
- **הטוקן לעולם לא:**
  - נכנס לייצוא, ל-Gist, ללוגים, לאבחון או להודעות.
  - נגיש ל-content scripts. כלל ה-ESLint `no-restricted-imports` אוסר על `src/entrypoints/github.content/**` לייבא את `src/features/auth/**`.
  - content scripts יכולים לקרוא `chrome.storage.local` כברירת מחדל [הנחה — לאימות: A15]. לכן ההסתרה נשארת. (2026-11-03, סקירת אבטחה L1: ה-background קורא בכל הפעלה ל-`storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` כשהדפדפן תומך בזה – Chrome 102 ומעלה; בדפדפן בלי התמיכה, כמו Firefox, זה נרשם ביומן והברירה נשארת. בדיקת import-closure מוודאת שאף מודול בצד ה-content script לא נוגע ב-`browser.storage`, ושאין בו קוד auth, API, corpus, `shared/db/db` או Dexie (L2), ובדיקת ה-build מחפשת בחבילה את מפתחות ה-auth מתוך הקבועים של `auth/auth-keys.ts`, כל `Authorization` ואת `api.github.com`.)
- **XSS:** כל תוכן חיצוני (תיאורים, הערות, topics) מוצג דרך React בלבד. `dangerouslySetInnerHTML` אסור, ונאכף בכלל `react/no-danger`.
- **קישורים (FR-17):**
  - `link-schema.ts` אחד מאמת כל קישור בכל גבול: קלט מה-UI, קובץ ייבוא, Gist והודעות.
  - רק `http:` ו-`https:`. כל scheme אחר נדחה, כולל `javascript:`, `data:`, `file:`, `chrome:`, `blob:`, `about:` ו-`chrome-extension:`. הבדיקה רצה על `protocol` אחרי parse עם `URL`, לא על המחרוזת. URL עם שם משתמש או סיסמה נדחה.
  - נרמול: trim, `https://` כשאין scheme, ועד 2,048 תווים אחרי הנרמול. כותרת עד 200 תווים.
  - הצגה רק דרך React, כ-`<a target="_blank" rel="noopener noreferrer">`, וה-`href` תמיד בא מ-URL שעבר את הסכמה. הכותרת מוצגת כטקסט עם `dir="auto"`.
  - התוסף לעולם לא שולף את יעד הקישור, את הכותרת שלו או את ה-favicon שלו: אין `fetch`, אין `<img>` מרוחק ואין prefetch. האייקון לפי סוג הוא אייקון מקומי בחבילה, והסוג נגזר מה-hostname בלבד (D38).
  - content scripts מקבלים רק את מה שהם מציגים: מספר בשורות, ורשימה רק לריפו שבדף. הם לא קוראים לשוניות אחרות. את ה-URL והכותרת של הלשונית הפעילה קורא רק ה-background, רק אחרי לחיצה של המשתמש (`activeTab`), ושום דבר לא נשמר לפני שהמשתמש לוחץ "שמירה". (2026-11-03, סקירת אבטחה M1: גם ברשימה של דף הריפו ה-content script מקבל מזהה, host וכותרת – לעולם לא את ה-URL, כי קישורי שיתוף של Drive ושל צ'אטים לא נכנסים ל-renderer של github.com; פתיחה עוברת דרך `links/open`, וה-background פותח את הלשונית.)
  - שמירה מהירה (M2, L10): `capture.pending` ב-`storage.session` (ראו 3.4), ו-`expiresAt` רחוק מ-2 דקות נדחה. לפני שמירה של URL שנלכד מתפריט ההקשר או מה-popup יוצאים ממנו חלקים שנראים כמו סוד: פרמטרים בשם `access_token`, `id_token`, `refresh_token`, `client_secret`, `password` או כל שם שמסתיים ב-`_token`, ו-`code`, `token`, `state` ודומיהם כשהערך באורך 16 תווים לפחות; ופרגמנט שמכיל כזה (למשל `#access_token=`) יוצא כולו. שאר ה-URL נשאר בדיוק כפי שהיה, והתשובה מסמנת `stripped`. קישור שהמשתמש מקליד או מדביק לא משתנה. ה-`CaptureForm` (חצי ה-UI) מציג את ה-URL המדויק ואת המקור ("מתפריט ההקשר" או "הלשונית הפעילה").
- **חוזה ה-UI המוזרק (2026-11-03, סקירת האבטחה של שלב 7, M1; מחייב את חצי ה-UI):**
  - Shadow root סגור (`attachShadow({ mode: 'closed' })`). זה לא גבול מול סקריפט של הדף, אבל מעלה את הרף.
  - ההערה המלאה (`annotations/get`) ורשימת הקישורים (`links/listByOwner`) נשלפות רק אחרי פעולה של המשתמש שהאירוע שלה `isTrusted`, למשל פתיחת הפאנל – לעולם לא בגלל ניווט לבד. ה-badges ברשימות מגיעים מ-`annotations/byFullNames` כרגיל. (2026-11-13, D60: תחילת ההערה, והכותרת וה-host של עד 3 הקישורים הראשונים, מגיעים עכשיו עם `annotations/state`, בתוך דלי `names` – לעולם לא ה-URL, הנתיב או ה-query. מה נכנס ל-DOM ומתי: מיד, בשורה השנייה של הפאנל הסגור, השורה הראשונה של ההערה (עד 160 תווים) וכותרות הקישורים, בלי `title` עם ה-host; עד 500 התווים הראשונים של ההערה וה-hosts רק בזמן שהכרטיס פתוח, אחרי ריחוף אמין של 250ms או לחיצה על host גלוי. ההערה המלאה וכל הקישורים עדיין נשלפים רק אחרי "הצגת הפרטים".) (עודכן 2026-11-13, אחרי הסקירות: לקישור שנשמר בלי כותרת משלו הכותרת היא ה-host, ולכן ה-host שלו מגיע לשורה מיד; כותרת שהיא כתובת עם נתיב או query יוצאת כ-host, כך שה-URL לא נכנס לדף גם דרך הכותרת. הריחוף נבדק גם כשההמתנה של 250ms נגמרת – `:hover` ו-`hostRefusalOf` – ומתחיל רק בתזוזה אמינה; הכרטיס ב-top layer נשאר מעל הדף רק עד אלמנט top layer מאוחר יותר.)
  - כל כתיבה וכל פעולה שמוציאה מהטוקן או פותחת לשונית (`annotations/update`, `tags/create`, `links/add`, `links/update`, `links/open`, `saved/add`, `inject/hidePage`, `dashboard/open`, `owner/listRepos`) רצה רק מאירוע עם `isTrusted`; אירוע סינתטי (`.click()` של הדף) לא עושה כלום. (2026-11-08, סבב 4, סקירת האבטחה LOW-1: הכלל לא נכון ל-`owner/libraryCount`, שנשלחת כשסרגל הבעלים עולה, בלי לחיצה; לכן היא לא מוציאה מהתקציב של הטוקן אלא מדלי קטן משלה (3.2), ובעלים שלא קיים נשמר בזיכרון שעה. `owner/listRepos` כבר לא מתקבלת מ-github.com.)
  - עורך ההערה בפאנל שומר רק מאירוע כזה (כפתור "שמירה", או יציאה מהשדה), לא מטיימר של autosave: קריאה מטיימר אינה `isTrusted`, והתקציב של הלשונית הוא 20 כתיבות ו-3 ריפוזיטוריז בדקה. ה-`NoteEditor` של הלוח, ששומר תוך כדי הקלדה, לא מתאים לפאנל כמו שהוא. (2026-11-04, סקירת האבטחה של ה-UI, M-1: יציאה מהשדה אינה אדם – `focus()` של הדף על אלמנט אחר גורם לדפדפן לשלוח `blur` שהוא `isTrusted` – ולכן ההערה נשמרת רק בלחיצה האמינה על "שמירה". הטיוטה נשמרת בזיכרון לכל ריפו, כך שיציאה מהשדה או סגירת הפאנל לא מאבדות כלום, ו"נשמר" נעלם כשממשיכים להקליד. ה-frame שבתוך ה-Shadow root מסומן `contenteditable="false"`, ו-`delegatesFocus` נשאר כבוי.) (2026-11-08, סקירת האבטחה של תיקוני ההמשך, LOW-2: סיכון שנשאר – שרשרת של הקשות. לחיצה אמינה שנגנבה (clickjacking) על "הצגת הפרטים" ואז על "+ קישור" נותנת פוקוס לשדה הכתובת, listener של הדף בשלב ה-capture על `keydown` משכתב את הערך ב-`execCommand`, וה-submit המשתמע שומר כתובת שהדף בחר. מה שנעשה: "+ תג", "+ קישור" ועריכת כותרת של קישור נפתחים רק מלחיצה אמינה, כך ש-`.click()` של הדף לא פותח טופס ולא נותן לו פוקוס. מה שלא נעשה: השער `seen` לא נוסף ל-`links/add`, ל-`links/update`, ל-`tags/create` ולשמירת ההערה, כי בלי IntersectionObserver v2 הוא לא עוצר את העקיפה של ה-listener (הסעיף הבא), ובדיקת הגודל שלו הייתה דוחה כתיבה בפאנל פתוח שגבוה מהחלון. סיכון מקובל.)
  - (2026-11-04, L-3) כל מה שמוצג ב-Shadow root סגור נחשף לסקריפטים של github.com: root סגור מסתיר צמתים, לא layout, ולכן נוכחות של host וגודלו, הבחירה של המשתמש ואולי חיפוש טקסט בדף חושפים את מה שבפנים. לכן מוצג שם רק מה שהמשטח צריך, והתצוגה המקדימה של ההערה ב-badges נשארת, כסיכון מקובל. (2026-11-08: הפאנל הסגור של דף ריפו זהה לכל ריפו, בספרייה או לא – הסמל, "הצגת הפרטים" ו"הסתר" – והדף לא מבקש עליו סיכום עד "הצגת הפרטים". L-2: השער של "הצגת הפרטים", "שמירה בתוסף" ו"הוספה מ-<login>" מתואר בסעיף הבא, כולל מה שהוא לא בודק.) (2026-11-08, סבב 3, D56: הפוך מ-L-3 לבקשת המשתמש. הפאנל הסגור של דף ריפו אומר מיד "בספרייה" או "לא בספרייה" ומה מצב ה-fork של המשתמש, והסרגל בדף של משתמש או ארגון אחר אומר "בספרייה: N מתוך M", עם כפתור "הוספת החסרים מ-<login>" שזהה בכל מצב. הראש של הפאנל והסרגלים בשורה אחת בגובה קבוע של 38px, והטקסט נחתך ולא נשבר, כך שהגודל והנוכחות של ה-host לא תלויים במצב. סיכון שנשאר, שהמשתמש קיבל: הטקסט עצמו בתוך ה-root הסגור עדיין מגיע לסקריפט של github.com דרך חיפוש טקסט (`window.find`), בחירה ו-API של מיקום הסמן, כך שדף יכול לדעת אם ריפו בספרייה, כמה מריפוזיטוריז של בעלים בספרייה, ואם יש למשתמש fork; והקריאה החינמית של `annotations/state` לכל שם, מ-URL שהדף זייף ב-`pushState`, חושפת עכשיו חברות ולא רק סיכומים – הפער ש-LOW-3 תיאר (תקרה לכל לשונית על שמות שונים בדקה) נשאר פתוח. `owner/libraryCount` עולה בקשת טוקן, כך שדף לא מונה בעלים בחינם. הערות, קישורים ותגים לא יוצאים לפני "הצגת הפרטים".) (2026-11-08, סבב 4: סקירת האבטחה LOW-2 – השרשרת (`pushState` ל-`/o/r`, עוגן שהדף מכניס, המתנה של כ-150ms ו-`window.find('Not in your library')`) לא צריכה הודעה מזויפת ולא מוציאה מתקציב, ומגיעה לכ-5 שמות בשנייה ללשונית; המידע הפרטי היחיד שהיא חושפת הוא חברות של ריפו ששמור רק בתוסף (כוכבים ובעלות כבר גלויים ב-GitHub), וה-API של מיקום הסמן כנראה לא ערוץ. נוספה התקרה שהפער של LOW-3 ביקש: לשונית שואלת ב-`annotations/state` על עד 20 ריפוזיטוריז שונים בדקה, והשאר נדחה בשקט. `owner/libraryCount` כבר לא עולה בקשת טוקן אלא דלי משלה (3.2). בדיקת E2E (`inject-layout.spec.ts`) משווה את גודל ה-host של הפאנל בשלושת המצבים (בספרייה, לא בספרייה עם fork של המשתמש, ה-fork עצמו) ושל סרגל הבעלים עם N=0 ו-N>0, באנגלית ובעברית (סקירת הקוד L12). לא נעשה: הטקסט כתוכן שנוצר ב-CSS (`::before { content: attr() }`), כי לא הוכח ב-E2E ש-`window.find` מדלג עליו וגם שקוראי מסך עדיין מקבלים אותו; הסיכון נשאר כמו קודם. סקירת הקוד M2: ברוחב רכיב מתחת ל-640px (container query) הראש והסרגל עוברים לשתי שורות בגובה קבוע של 76px, המצב בראשונה והפעולות בשנייה, ומתחת ל-480px שם המותג מוסתר והסמל נשאר; הגובה תלוי ברוחב בלבד, לא במצב.) (עודכן 2026-11-12, D59, R5-M1: ההסבר שהמידע הפרטי היחיד שהבדיקה חושפת הוא חברות כבר לא נכון. עכשיו נחשפים גם עד 4 שמות של תיקיות ותגים ו"יש הערה" (לא תוכן ההערה), עד 5 ריפוזיטוריז בספרייה ללשונית בדקה, והמשתמש קיבל את זה.) (עודכן 2026-11-13, D60: נחשפים גם השורה הראשונה של ההערה וכותרות של עד 3 קישורים מיד, ועד 500 התווים הראשונים של ההערה וה-hosts אחרי ריחוף או לחיצה, באותו דלי; גובה ה-host אומר אם לריפו יש הערה או קישורים. המשתמש קיבל את זה.)
  - (2026-11-08, סקירות השער של תיקוני ההמשך: אבטחה LOW-1 וקוד L-A; הנוסח הקודם כאן, "פועלים רק מלחיצה אמינה על host גלוי", לא היה נכון.) השער של "הצגת הפרטים", "שמירה בתוסף" ו"הוספה מ-<login>" (`useSeen`) לא מבטיח שה-host גלוי; הוא בודק את מה שאפשר לבדוק בזמן הלחיצה. נבדק בזמן שהלחיצה נשלחת: האירוע `isTrusted`; ה-host מחובר לדף; `checkVisibility` עם `opacityProperty` ו-`visibilityProperty` וגם השמות הישנים `checkOpacity` ו-`checkVisibilityCSS` (Chrome 105–120), ובלעדיו ה-`visibility` המחושב; ה-host לא רחב ולא גבוה מהחלון; וב-host ובכל אב שלו עד השורש, לפי ההורים ב-DOM ולא לפי העץ השטוח (גם דרך ה-host של Shadow root של הדף): מכפלת ה-opacity לפחות 0.9; ובכל אב חוץ מ-html ו-body: בלי `filter`, בלי `mask-image` (וגם `-webkit-mask-image` ו-`-webkit-mask-box-image-source`), `mix-blend-mode` רגיל, ומכפלת ה-zoom לפחות 0.9; transform לא נבדק לפי הערך שלו אלא לפי הגודל שבו ה-host מצויר מול גודל ה-layout שלו, אחרי שה-zoom יוצא (בין 0.9 ל-1.1), ו-host שהפך את גבו (`backface-visibility: hidden` עם transform בתלת-ממד) נדחה. כללי `:host` עם `!important` נועלים ב-host עצמו את ה-opacity, ה-visibility, ה-filter, ה-transform, ה-translate, ה-scale, ה-rotate, ה-zoom, ה-offset-path, ה-mix-blend-mode, ה-position, ה-clip-path וה-mask (בדיקת Playwright ב-Chromium מול כלל `!important` של הדף ומול style inline עם `!important`). נבדק בזמן ה-render ולא בזמן הלחיצה: ה-host יושב צמוד לעוגן שלו (עם אותו הורה כמו העוגן, לפניו או אחריו, או בתוכו – סקירת הקוד L2 של סבב 3); host שהדף העביר לעטיפה משלו נחשב מיושן ומוחלף ב-render הבא, שרץ רק אחרי 150ms בלי שינוי childList בדף (nav-observer.ts) ובלי זמן המתנה מרבי, כך שדף שמשנה את ה-DOM בלי הפסקה דוחה אותו כרצונו. ה-frame נועל את סגנונות הטקסט שעוברים בירושה מה-host: `font-family: system-ui, sans-serif` (משפחה גנרית, ש-`@font-face` של הדף לא יכול להגדיר מחדש; סטייה קטנה מ-D53, ב-T7.27), `-webkit-text-fill-color: currentColor`, `-webkit-text-security: none`, `text-shadow: none`, `text-indent: 0` ו-`writing-mode: horizontal-tb`. הצבעים של ה-frame לא נעולים: הם באים ממשתנים `--ro-*`, ולכן (2026-11-08, LOW-4) כל טעינה של ה-content script נותנת להם סיומת אקראית של 48 ביט, כך שכלל `@property` של הדף, שחל על כל המסמך, לא מוצא אותם. לא נבדק, כסיכון מקובל: אלמנט של הדף שמצויר מעל ה-host (כיסוי); חיתוך בידי אב (`overflow` או `clip-path` על אב); תזוזה של ה-host רגע לפני הלחיצה (גם ב-margin שלילי או בגלילה); host שהדף מציג רק בזמן שהלחיצה נשלחת (listener בשלב ה-capture על `window` מבטל את ההסתרה, ו-listener בשלב ה-bubble מחזיר אותה לפני הציור הבא) – רק IntersectionObserver v2 (`trackVisibility`) יכול לתפוס את זה, והוא לא נוסף בסבב הזה, וב-Firefox אין v2 בכלל, כך ששם הסיכון נשאר גם אחריו; סגנונות טקסט אחרים שעוברים בירושה ולא ננעלו; ושאר הכפתורים ("הסתר", "פתיחת הלוח", הקישורים, התגים ושמירת ההערה) נבדקים רק ב-`isTrusted`. (2026-11-08, סקירת הקוד הסופית M1: השער לא ידחה יותר משתמשים אמיתיים. html ו-body פטורים מבדיקת ה-filter, ה-mask, ה-blend וה-zoom – שם תוספי מצב כהה (Dark Reader במצב filter), ניגודיות, גווני אפור וזום שמים את השינוי לכל הדף – אבל ה-opacity שלהם נכפל; `translateZ(0)`, אנימציה שנגמרה, `will-change`, `contain` ו-`position: sticky` לא משנים את הגודל ולכן עוברים, וגם הזזה בלבד עוברת – זה הסיכון של תזוזה שכבר מקובל; רוחב עם שבר עשרוני נמדד בפיקסלים שלמים מול החלון. לחיצה אמינה שנדחתה לעולם לא שקטה: שורת הסטטוס של הרכיב אומרת `errors.inject.hiddenHost`, והאבחון מקבל רק את שם הבדיקה. LOW-6: `:host` מתחיל ב-`all: initial !important` ואחריו `display: block` והנעילות, כך שגם הגודל, ה-overflow והשוליים שהדף שם על ה-host מתאפסים, והנעילות כוללות גם outline, `-webkit-mask-box-image` ו-`backface-visibility`; ל-`::before` ול-`::after` של ה-host אין תוכן (נבדק ב-Chromium); וה-frame נועל גם hyphens, `hyphenate-character`, `font-size-adjust`, `-webkit-text-stroke` ו-`word-spacing`. LOW-5, סיכון שנשאר: ההליכה לפי הורי ה-DOM לא נכנסת ל-slot – דף שמצמיד Shadow root סגור עם הקצאת slot ידנית להורה של ה-host ושם אותו מתחת לעטיפה שקופה עוקף את הבדיקה, ו-`assignedSlot` מחזיר null ב-root סגור; ה-fixtures סטטיים ולא יכולים להראות Shadow roots ש-GitHub מצמיד בקוד, ולכן לא נוספה דחייה של אב שהוא shadow host, שהמשתמש עלול לפגוש ראשון.) (2026-11-08, סבב 4: סקירת האבטחה LOW-4 – בדיקת הגב הבטיחה יותר ממה שבדקה. עכשיו גם `scale` עם ערך שלישי שאינו 1 (למשל `1 1 -1`) ו-`translate` עם רכיב Z נחשבים transform בתלת-ממד, ו-host מתחת ל-`backface-visibility: hidden` איתם נדחה. ב-html וב-body נדחה כ-`filter` מסנן שמעלים את הדף – opacity מתחת ל-0.9, brightness או contrast מתחת ל-0.1, או blur – ו-`url(` (מסנני SVG של תוספי עיוורון צבעים), invert, hue-rotate וגווני אפור עוברים. mask ו-blend על html ו-body נשארים פטורים: לפי הסקירה הפטור של html ו-body לא מוסיף דבר על הסיכון של כיסוי שכבר מקובל. סקירת הקוד M2: טבעת הפוקוס של כפתורי הראש והסרגל מצוירת בתוך הכפתור (`outline-offset: -3px`), כי השורות בגובה קבוע חותכות את מה שמחוץ להן.) (עודכן 2026-11-12, D59: "הצגת הפרטים", "שמירה בתוסף" ו"עריכה בלוח" מהראש הסגור עוברים את שער הנראות `useSeen` (R5-L1); לחיצה גנובה אחת על "שמירה בתוסף" בראש היא סיכון מקובל (R5-L3).)
  - (2026-11-04, סקירת הקוד H2) אירועי מקלדת (`keydown`, `keypress`, `keyup`) נעצרים ב-Shadow root של כל רכיב, כדי שקיצורי המקלדת של GitHub לא יתפסו את מה שמקלידים בשדות שלנו.
  - ה-UI המוזרק לעולם לא מבקש טוקן או סוד אחר, ולא מציג את `viewerLogin` ב-DOM.
  - סגנונות רק דרך `adoptedStyleSheets` (`new CSSStyleSheet()` ו-`replaceSync`), בלי `<style>` ובלי `<link>` (L8), ובלי `web_accessible_resources`.
  - לעולם לא `world: 'MAIN'`, ולא הזרקה של `<script>`.
  - מחיקה לא נעשית בדף: ניקוי הערה, הסרת קישור וביטול שמירה פותחים את הלוח ב-`#/repo/<owner>/<name>`. הכפתור בדף בעלים רק פותח את `#/owner-import/<login>`, והבחירה והאישור בלוח.
  - "הסתר" שולח את `pageKey` של הדף שהוצג, וההחלטה מה להציג נשענת על `hiddenHere`, `enabled` ו-`surfaces` מ-`inject/context` (L3).
  - תשובה `errors.inject.busy` (התקציב של הלשונית, 3.2) מוצגת כהודעה שקטה, בלי ניסיון חוזר אוטומטי.
- **גרסה קודמת של הערה (M3):** עריכת הערה מדף של github.com שומרת, לכל ריפו, את הגוף שלפני רצף העריכות מהדף בטבלה `noteVersions` של IndexedDB (לא ב-`storage.local`), באותה טרנזקציה של הכתיבה. עריכות נוספות באותו רצף לא דורסות אותה, ועריכה בכל מקום אחר (הלוח, ייבוא, סנכרון) מסיימת את הרצף. הגרסה נשמרת 14 יום, לא נכנסת לייצוא ול-Gist, והלוח משחזר אותה דרך ה-store (`notes/note-versions.ts`); הגוף שהשחזור מחליף הופך לגרסה, כך ששחזור אפשר לבטל.
  - קישורים נכנסים לייצוא ול-Gist. קישור שיתוף ש"כל מי שיש לו את הקישור" יכול לפתוח נחשף לכל מי שמחזיק בקובץ או ב-URL של ה-Gist, והממשק אומר את זה (R24).
- **ייבוא מדף בעלים (FR-19):**
  - רשימת הריפוזיטוריז באה רק מה-API דרך ה-background, עם Zod על כל תשובה. ה-picker לא קורא שמות או מזהים מה-DOM.
  - ה-login מה-URL עובר regex לפני כל בקשה, והנתיב נבנה עם `encodeURIComponent`.
  - ה-content script מקבל רק את השדות שה-picker מציג, ורק לבעלים של הדף. תיאורים מוצגים דרך React בלבד. (2026-11-03: ה-picker עובר ללוח, ולכן `owner/listRepos` מתקבלת גם מדפי התוסף. השורות אומרות אילו ריפוזיטוריז של הבעלים כבר שמורים בתוסף (`state: 'saved'`) – זה מקובל (L6). ה-login שחוזר מ-`GET /users/{owner}` חייב לעבור את כלל ה-login ולהיות זהה למבוקש בלי רישיות לפני שבונים ממנו נתיב (L6), והסוג נשמר בזיכרון שעה, כך שעמוד של ה-picker עולה בקשה אחת (M3).)
  - כתיבה ל-GitHub (כוכב) רק אחרי preview ואישור, דרך ה-throttle המשותף.
- **שקיפות:** אין שרת, אין analytics ואין קוד מרוחק. ההצהרה מופיעה בממשק ובדף החנות [דוח §6]. גם הפונטים בחבילה ולא נטענים משרת חיצוני, וה-CSP של דפי התוסף כולל `font-src 'self'` (D54).
- **קובץ הייצוא:** עשוי להכיל שמות של ריפוזיטוריז פרטיים, והממשק מזהיר מזה.
- **fixtures בבדיקות:** משתמשים בטוקנים מזויפים בלי קידומות אמיתיות, כדי ש-gitleaks לא יתריע.

### 3.11 פריסת הקוד (לפי feature/domain)

```
github_ext/
  .github/workflows/ci.yml, dom-drift.yml (P7)      .github/dependabot.yml
  .husky/pre-commit, .husky/commit-msg
  spikes/ (P0; spikes/out/ ignored)                  store/ (P10)
  src/
    entrypoints/
      background.ts
      dashboard/        index.html, main.tsx, App.tsx, routes.tsx
      options/          index.html, main.ts
      popup/            index.html, main.tsx, Popup.tsx              (P7)
      github.content/   index.ts                                     (P7)
    features/
      auth/             token-store.ts, token-obfuscation.ts, token-schema.ts, verify-token.ts,
                        host-permission-check.ts (P10), OnboardingWizard.tsx, TokenInstructions.tsx
      github-api/       http-client.ts, errors.ts, link-header.ts, rate-limit.ts, schemas.ts,
                        starred-api.ts, user-repos-api.ts, graphql-client.ts (P3), gist-api.ts (P8),
                        owner-repos-api.ts (P7), write-throttle.ts (P7)
      corpus/           merge-repos.ts, corpus-sync.ts, reconcile.ts, sync-lock.ts, sync-scheduler.ts,
                        repo-store.ts, sync-state-store.ts, SyncStatus.tsx
      search/           repo-view.ts, filters.ts, sort.ts, search.ts, query-state.ts
      dashboard-ui/     Layout.tsx, RepoGrid.tsx, RepoCard.tsx, RepoRow.tsx, ViewModeToggle.tsx, FilterBar.tsx, SearchBox.tsx,
                        SortMenu.tsx, EmptyState.tsx                                   (D52: cards + compact rows)
      tags/             tag-normalize.ts, tag-store.ts, repo-tag-store.ts, TagPicker.tsx, TagManager.tsx, TagBadge.tsx
      notes/            note-store.ts, NoteEditor.tsx
      links/            link-schema.ts, link-kind.ts, link-order.ts, link-store.ts, LinksSection.tsx, LinkCountChip.tsx,
                        link-handlers.ts (P7), capture.ts (P7), context-menu.ts (P7), CaptureForm.tsx (P7)
      saved/            saved-store.ts, saved-refresh.ts, SavedBadge.tsx, StarAction.tsx, AddRepoByName.tsx,
                        saved-handlers.ts (P7)                                         (FR-19)
      export-import/    export-file-schema.ts, export.ts, import.ts, import-preview.ts, backup-store.ts, ExportImportPanel.tsx
      folders/          folder-store.ts, folder-item-store.ts, unsorted.ts, triage-keys.ts,
                        FolderSidebar.tsx, FolderView.tsx, UnsortedQueue.tsx,
                        folder-tree.ts, FolderTree.tsx, FolderTreePicker.tsx, FolderBreadcrumbs.tsx, MoveFolderDialog.tsx (FR-18)
      owners/           owner-groups.ts, OwnersSection.tsx (P4, FR-20); owner-handlers.ts, import-plan.ts,
                        import-runner.ts, undo-import.ts, import-batch-store.ts, OwnerPicker.tsx, ImportPreview.tsx (P7, FR-19)
      follow-ups/       due-calc.ts, follow-up-store.ts, snooze.ts, reminder-scheduler.ts, notifier.ts,
                        badge.ts, notification-capabilities.ts (P10), FollowUpPicker.tsx, DueView.tsx
      bulk/             selection.ts, bulk-plan.ts, bulk-apply.ts, undo-log.ts, unstar-runner.ts, BulkBar.tsx, BulkPreviewDialog.tsx
      auto-tag/         topic-frequency.ts, suggest-tags.ts, AutoTagReview.tsx
      inject/           page-detect.ts, selectors.ts, nav-observer.ts, annotations-client.ts, mount.ts,
                        inject-settings.ts, StarsTabBadges.tsx, ReposTabBadges.tsx, RepoPagePanel.tsx, InjectToolbar.tsx,
                        RepoPageLinks.tsx (FR-17), RepoPageSaved.tsx (FR-19), github-color-mode.ts (D53)
      gist-sync/        gist-payload.ts, merge.ts, gist-sync.ts, gist-scheduler.ts, tombstone-gc.ts,
                        note-conflicts-store.ts, GistSyncSettings.tsx, NoteConflicts.tsx
      github-lists/     lists-graphql.ts, lists-read.ts, membership-index.ts, import-lists.ts (P4),
                        lists-token.ts, budget.ts, plan-writeback.ts, throttle.ts, outbox-store.ts,
                        outbox-runner.ts, verify.ts, ListsMappingPanel.tsx, WritebackPreview.tsx (P9)
      settings/         settings-schema.ts, settings-store.ts, SettingsPage.tsx, PrivacyStatement.tsx, Diagnostics.tsx
      ics-export/       ics.ts (P11)
    shared/
      db/ (db.ts, schema.ts, types.ts)   messaging/ (protocol.ts, router.ts, client.ts)
      i18n/ (en.ts, he.ts, use-t.ts, direction.ts)   sync-meta/ (device-id.ts, stamp.ts)
      time/clock.ts   hooks/use-debounce.ts   ui/ (shared components; theme/: theme.ts, use-theme.ts -- D50, D51)   logger.ts   result.ts
    assets/fonts/     Secular One, Heebo, Space Mono (woff2 subsets) + OFL license files (D54)
  tests/
    setup/vitest.setup.ts   msw/ (server.ts, handlers/*)   fixtures/ (github-api/*.json, github-dom/*.html)
    e2e/ (fixtures.ts, mock-github-server.ts, *.spec.ts)
  wxt.config.ts  tsconfig.json  eslint.config.js  .prettierrc.json  vitest.config.ts  playwright.config.ts
  commitlint.config.js  package.json  pnpm-lock.yaml  LICENSE  .gitignore  .env.example  PRD.md
```

בדיקות unit ו-integration יושבות ליד הקוד שהן בודקות (`*.test.ts(x)`). בדיקות E2E יושבות ב-`tests/e2e/`.

---

## 4. החלטות ברירת מחדל (אפשר לשנות כל אחת מהן באישור)

| # | החלטה | ברירת מחדל | חלופה | למה |
|---|---|---|---|---|
| D1 | framework | WXT + TypeScript strict + React + Tailwind CSS; shadcn/ui אופציונלי | Plasmo; Vite ידני | בסיס קוד אחד לשלוש חנויות, כמו ב-Konnen וב-Nested star lists [דוח §6]; תואם ל-CLAUDE.md |
| D2 | package manager | pnpm | npm | מהיר, lockfile קשיח |
| D3 | DB | Dexie על IndexedDB | `idb` | גרסאות ומיגרציות, טרנזקציות, `liveQuery`. IndexedDB הוא הדפוס שהכלים ששרדו התכנסו אליו [דוח §5] |
| D4 | ולידציה | Zod בכל גבול: GitHub API, ייבוא, `storage.local`, הודעות, Gist | Valibot | ER-4 |
| D5 | unit/integration | Vitest + fake-indexeddb + msw | Jest | ESM, מהיר, תואם Vite ו-WXT |
| D6 | E2E | Playwright ב-Chromium בלבד (persistent context); Firefox ו-Edge ב-smoke ידני | – | Playwright טוען תוספים רק ב-Chromium [הנחה — לאימות: A2]. נמסר בבריף כעובדת פלטפורמה, לא מהמחקר |
| D7 | כיסוי | 80% על `src/features/**` ו-`src/shared/**`; `src/entrypoints/**` מוחרג ומכוסה ב-E2E | 80% על הכול | יעד ריאלי: בדיקות unit ו-integration נושאות את הכיסוי |
| D8 | i18n | en + he; מילון עם טיפוסים ו-`dir` דינמי; `_locales` רק למחרוזות ה-manifest | i18next | החלפת שפה בזמן ריצה, בלי תלות בשפת הדפדפן |
| D9 | auth | fine-grained PAT שהמשתמש מדביק; ב-`storage.local`; מוסתר, לא סודי | OAuth device flow (P11) | אין שרת; הרשאות מינימליות [דוח §6] |
| D10 | טוקן ל-Lists | אותו טוקן אם S1 יאשר; אחרת משבצת classic `user` נפרדת | טוקן classic אחד לכול | לא להרחיב את הטוקן הראשי |
| D11 | UI ראשי | לוח בקרה בלשונית (`dashboard.html`) | side panel | עמידות לשינויי DOM [דוח §6]; side panel שונה בין דפדפנים [הנחה — לאימות: A16] |
| D12 | popup (עודכנה ב-2026-11-02) | popup קטן מ-P7 עם שתי פעולות: שמירת הלשונית הפעילה כקישור (FR-17) ופתיחת הלוח. עד P7 הלחיצה על האייקון פותחת את הלוח. הערך הקודם, עד 2026-11-02: "אין; לחיצה על האייקון פותחת את הלוח" | תפריט הקשר בלבד, והלחיצה על האייקון ממשיכה לפתוח את הלוח | FR-17: לשמור את הלשונית הפתוחה (מסמך Drive, צ'אט מחקר) בלי לעבור ללוח. הנימוק לערך הקודם היה "פחות קוד" |
| D13 | מקור הקורפוס | REST + Link pagination | GraphQL `starredRepositories` | `isOverLimit` לא מתועד [דוח §6] |
| D14 | גרסת API | `X-GitHub-Api-Version: 2026-03-10` | ברירת המחדל `2022-11-28` (נתמכת עד כמרץ 2028) | מונע הגירה כפויה [GNF Q3] |
| D15 | היקף "בבעלות" | `affiliation=owner&visibility=all` | גם collaborator ו-organization_member | טוקן fine-grained קשור ל-resource owner אחד [GNF Q2] |
| D16 | תדירות סנכרון | אינקרמנטלי כל 6 שעות ובפתיחת הלוח; מלא בהפעלת הדפדפן (אם עברו 12 שעות) ופעם ביום | מלא בכל פתיחה | העלות כאחוז מהתקציב [דוח §1] |
| D17 | תזכורות | alarm סורק אחד (15 דקות) + alarm חד-פעמי לפריט הקרוב + catch-up בהפעלה | alarm לכל ריפו | עמידות להפעלה מחדש [הנחה — לאימות: A1]; מגבלות כמות [הנחה — לאימות: A32] |
| D18 | `notifications` | הרשאה אופציונלית, עם badge כ-fallback | חובה בהתקנה | מזעור הרשאות |
| D19 | הגדרת "לא מסווג" | בלי תגים ובלי תיקיות; "דלג" תקף לסשן בלבד | דגל "נסקר" מתמיד | מודל פשוט |
| D20 | auto-tag | סף של לפחות 5 ריפוזיטוריז, עד 30 הצעות לסבב, אישור חובה | בלי סף | BGSM #9 [BE ראיות]; האזהרה של Starcat [דוח §6] |
| D21 | undo | יומן מתמיד: 20 פעולות או 7 ימים | בזיכרון בלבד | שורד סגירת לשונית |
| D22 | ייצוא JSON | ב-Phase 3 | אחרי ההזרקות (הסדר שהוצע בבריף) | "מהיום הראשון" [דוח §6]; האזהרה "uninstalling may delete notes" [דוח §2] |
| D23 | Gist | Gist סודי אחד; LWW לכל רשומה + tombstones + עותקי קונפליקט; debounce של 30 שניות | LWW לכל הקובץ | לא לאבד עריכות |
| D24 | Lists | חד-כיווני; opt-in לכל תיקייה; פרטי כברירת מחדל; throttle של 60 לדקה ו-450 לשעה; ריפוזיטוריז בבעלות שלא בכוכב מוחרגים עד S2 | דו-כיווני | replace-all ותקרת 32 [דוח §1] |
| D25 | spikes נוספים | S6 ו-S7, בנוסף ל-S1–S5 | רק S1–S5 | `node_id`, `parent`, ETag ומגבלות Gist לא נבדקו במחקר |
| D26 | הזרקה | content script יחיד עם router ו-Shadow DOM; מתג גלובלי, מתג לכל משטח ו"הסתר" | שלושה scripts | בידוד סגנונות, ונקודת כשל אחת |
| D27 | חיפוש | חיפוש פנימי בזיכרון (tokens עם AND) | MiniSearch | מספיק ל-10,000; MiniSearch רק אם תקציב הביצועים לא מתקיים |
| D28 | רשת ורשימה וירטואליות | `@tanstack/react-virtual`, גם לרשת הכרטיסים (שורות של כרטיסים בגובה קבוע, D52) | react-window | BGSM משתמש בטבלה וירטואלית [BE ראיות] |
| D29 | תאריכים | date-fns | Temporal | שעון קיץ ואזורי זמן |
| D30 | מזהים | `crypto.randomUUID()` | ulid | בלי תלות נוספת |
| D31 | רישיון | MIT (placeholder) | Apache-2.0 | ER-7 |
| D32 | Node | ה-LTS הנוכחי (24.x) [הנחה — לאימות: A34] | 22.x | – |
| D33 | git | commit bootstrap יחיד על `main` (החריג היחיד); ענף לכל שלב; PR + סקירה; commitlint ו-husky שחוסם commit על `main` | – | ER-6: אין דרך ליצור את `main` כבסיס ל-PR בלי commit שורש |
| D34 | חומרי המחקר ב-repo | `research_notes/` ו-`reports/` ב-`.gitignore` עד סקירת פרטיות | לכלול אותם | הם עשויים להכיל פרטי חשבון |
| D35 | logger | `src/shared/logger.ts` מדפיס רק כש-`import.meta.env.DEV`; ב-production – רק ring buffer לאבחון | – | ER-4 |
| D36 | אכיפה מכנית | ESLint: `no-console`, `max-lines` (אזהרה ב-400, שגיאה ב-800), `max-lines-per-function` 50, `max-depth` 4, `functional/immutable-data`, `react/no-danger`, `react/jsx-no-literals` (כל מחרוזת גלויה דרך i18n, FR-16) | code review בלבד | ER-2, ER-3, ER-4 |
| D37 | שם | "Repo Organizer for GitHub" | – | דפוס "X for GitHub" [דוח §2]; [הנחה — לאימות: A33] |
| D38 | סוג קישור | נגזר מקומית מה-hostname בטבלה קבועה ב-`link-kind.ts` (Google Drive, Claude, ChatGPT, Gemini, Perplexity, GitHub, Notion, וידאו, ו"אתר" לכל השאר), ולא נשמר ברשומה | unfurl: שליפת כותרת ו-favicon מהדף | NFR-02: אין קריאות לאתרי צד שלישי; עדכון הטבלה לא דורש מיגרציה, וייבוא או Gist לא יכולים להביא סוג שגוי |
| D39 | אחסון קישורים | רשומה נפרדת לכל קישור בטבלה `links`, עם `SyncMeta`; עד 50 קישורים פעילים לבעלים; URL כפול אצל אותו בעלים נדחה | מערך קישורים בתוך רשומה אחת לכל ריפו | LWW לכל רשומה לא מאבד הוספות מקבילות משני מכשירים (3.7); מערך היה נדרס כולו |
| D40 | שמירה מהירה | popup (D12) עם `activeTab`, ופריט "שמירה כקישור לריפו…" בתפריט ההקשר על דפים ועל קישורים, שפותח את `dashboard.html#/capture` | הדבקת URL ידנית בלוח בלבד | בלי הרשאת `tabs` ובלי host permissions חדשות [הנחה — לאימות: A36] |
| D41 | עומק תיקיות | עד 4 רמות; תיקייה ברמה העליונה היא רמה 1 | בלי מגבלה; 2 רמות | עץ עמוק פוגע בשימושיות ובניווט מהמקלדת (R26), ו-4 רמות מספיקות לתחום, תת-תחום, נושא ופרויקט |
| D42 | מחיקת תיקייה עם תת-תיקיות | תת-התיקיות הישירות עולות רמה אחת; ריפוזיטוריז לא נמחקים, הם רק מאבדים את החברות בתיקייה שנמחקה | מחיקה של כל תת-העץ, באישור | לא לאבד מבנה בטעות |
| D43 | סינון ומונים לפי תיקיית אב | כוללים את כל הצאצאים; המונים סופרים ריפוזיטוריז ייחודיים בתת-העץ | רק מה שישירות בתיקייה, עם מתג "כולל תת-תיקיות" | כך מתנהגות תיקיות שמשתמשים מכירים |
| D44 | שיקוף תיקייה ל-Lists | תיקייה ממופה נכתבת עם כל הצאצאים שלה לרשימה אחת שטוחה; תת-תיקייה ממופה בנפרד רק בבחירה מפורשת, וכל בחירה צורכת רשימה מתוך 32 | רשימה לכל תיקייה בעץ, עם שמות `parent/child` (כמו ב-Nested star lists, later) | Lists שטוחות, עם תקרה של 32 רשימות ושמות של עד 32 תווים [דוח §1]; ההיררכיה נשמרת בתוסף, בייצוא וב-Gist |
| D45 | ברירת מחדל בייבוא מדף בעלים | שמירה בתוסף בלבד: פרטית, ובלי הרשאת כתיבה. "סימון בכוכב ב-GitHub" במרחק לחיצה אחת, לכל שורה ולכולן | סימון בכוכב כברירת מחדל | כוכב הוא פעולה ציבורית ב-GitHub ודורש Starring write; שמירה לא משאירה עקבות בחשבון |
| D46 | forks ו-archived ב-picker | מוסתרים כברירת מחדל, עם מתג ומונה גלוי של המוסתרים | מוצגים | בארגונים רבים הם חלק ניכר מהרשימה, ובדרך כלל לא מחפשים אותם |
| D47 | יעד ברירת מחדל בייבוא | תיקייה חדשה בשם הבעלים, שנוצרת רק באישור; לכל שורה אפשר לבחור תיקייה או תת-תיקייה קיימת | בלי תיקייה (הריפוזיטוריז נכנסים ל"לא מסווג") | הבעלים נשאר יחידה אחת, ו-undo מוחק את התיקייה אם היא ריקה |
| D48 | חלק "ארגונים" בסרגל הצד | 8 הבעלים עם הכי הרבה ריפוזיטוריז, והשאר תחת "עוד" | כל הבעלים | רשימה ארוכה דוחקת את עץ התיקיות |
| D49 | unstar מתוך התוסף | ברירת המחדל "להשאיר כשמור בתוסף"; "הסרה" בלחיצה אחת | "הסרה" כברירת מחדל | לא לאבד ריפו שהמשתמש עדיין מארגן |
| D50 | סגנון חזותי | "קטלוג" בכל המסכים: שחור-לבן, כרטיסי אינדקס וצורות מרובעות. פונטים: Secular One לכותרות, Heebo לממשק ו-Space Mono לקוד ולמזהים. צבע הדגשה יחיד, רק למצבי נבחר, פעיל ו"due היום". ערכה בהירה וכהה, עברית RTL ואנגלית LTR. הטוקנים מוגדרים בקוד ולא בתוכנית | עיצוב ברירת המחדל של shadcn/ui, או סגנון GitHub (Primer) | בחירת המשתמש [בקשת משתמש 2026-11-02] |
| D51 | ערכת נושא | בהירה, כהה או לפי המערכת; ברירת המחדל: לפי המערכת. חלה על הלוח, על ה-popup ועל כל דף של התוסף, אבל לא על ה-UI המוזרק (D53). החלטה שהמשתמש יכול לבטל | בהירה בלבד; כהה כברירת מחדל | מכבדת את העדפת המערכת בלי הגדרה ידנית |
| D52 | תצוגת הרשימה בלוח | רשת וירטואלית של כרטיסי אינדקס בגובה קבוע, ומצב רשימה צפופה (שורה אחת לריפו) עם מתג שנשמר ב-`settings.v1` | רשימה וירטואלית של שורות בלבד (התוכנית הקודמת) | סגנון הקטלוג (D50); גובה קבוע שומר על וירטואליזציה פשוטה ומהירה (NFR-04) |
| D53 | UI מוזרק ב-github.com | וריאנט "שקט" של הקטלוג: קווים דקים של 1px בצבע ניטרלי, תגים קטנים, בלי מסגרות כבדות, וסימן ריבועי קטן שמבדיל את הרכיבים שלנו משל GitHub. בהיר או כהה לפי מצב הצבע של GitHub [הנחה — לאימות: A42], לא לפי D51. הגופן של GitHub, בלי פונטים מהתוסף. `lang` ו-`dir` לפי שפת התוסף, על ה-Shadow root בלבד | הסגנון המלא, לפי הגדרת הערכה של התוסף | השתלבות בדף ובערכה של GitHub; פונטים מהתוסף בתוך הדף היו דורשים `web_accessible_resources`, שחושף את התוסף לדפי האתר |
| D54 | פונטים | שלוש המשפחות נארזות בתוסף כ-woff2 (subsets עברית ולטינית לפי מה שכל משפחה צריכה), עם קובצי רישיון OFL. לעולם לא נטענות מ-Google Fonts בזמן ריצה, וה-CSP של דפי התוסף כולל `font-src 'self'` | Google Fonts בזמן ריצה | NFR-02: בלי שרתי צד שלישי (Google הייתה רואה כל פתיחה של הלוח); עובד גם בלי רשת |
| D55 | GitHub בחינם בלבד (2026-11-03) | ה-repo פרטי, בתוכנית החינמית של GitHub. לא משתמשים בתכונות שב-repo פרטי דורשות מנוי: branch protection ו-rulesets, וגם draft PR ו-CODEOWNERS [הנחה — לאימות]. "אין commit על `main`" נאכף ב-`pre-commit` של T1.13 וב-ER-6. ה-CI נשאר בתוך המכסה החודשית החינמית של Actions ל-repo פרטי (2,000 דקות Linux, שמוצגות היום גם כ-12$ של שימוש), לפי T1.14. בהגדרות החיוב של החשבון, תקציב Actions של 0$, כדי שחריגה תעצור את ה-CI עד החודש הבא ולא תחויב | GitHub Pro; repo ציבורי כבר עכשיו | בקשת המשתמש. repo ציבורי מקבל branch protection ודקות CI בלי הגבלה בחינם, ואפשר לשקול אותו אחרי סקירת הפרטיות (T10.07) |
| D56 | מצב הספרייה בדפי github.com (2026-11-08, בקשת המשתמש בסבב 3 של הניסיון) | הפאנל הסגור של דף ריפו אומר מיד "בספרייה" או "לא בספרייה" ומה מצב ה-fork של המשתמש (בדף ה-fork, ו"יש לכם fork: ..." בדף ה-upstream), והסרגל בדף של משתמש או ארגון אחר "בספרייה: N מתוך M", עם "הוספת החסרים מ-<login>" שפותח את ה-picker. השורה בגובה קבוע ונחתכת, כך שהקופסה לא תלויה במצב; הערות, קישורים ותגים רק אחרי "הצגת הפרטים" | L-3: פאנל סגור זהה לכל ריפו, וסרגל זהה בכל מצב של הספרייה (הערך הקודם, 2026-11-04) | המשתמש בחר בנראות של מצב הספרייה על פני L-3: "זה מבלבל, אני רוצה לדעת שהריפו הזה כבר אצלי". הסיכון שנשאר מתועד ב-3.10 |
| D57 | מצב ה-forks של המשתמש (2026-11-08, T11.06 הוקדם לבקשת המשתמש) | לכל fork בבעלות: `GET /repos/{fork}` בשביל `parent` ושני הענפים הראשיים, ואז compare של `{parentDefault}...{forkOwner}:{forkDefault}` עם `per_page=1`. נבדק עם הסנכרון המלא היומי (fork שנבדק לפני פחות מ-23 שעות מדולג) ובלחיצה על "בדיקה עכשיו"; עד 100 forks בריצה, אחד אחרי השני, הישן ביותר ראשון; הריצה נעצרת בשקט ב-rate limit, בכשל רשת, בטוקן שבוטל או כשנשארות פחות מ-500 בקשות, ובדיקה שנכשלה משאירה את המצב הקודם. נשמר ב-`forkStatus` (v7), נתון שנגזר מ-GitHub: בלי SyncMeta, לא בייצוא ולא ב-Gist. (2026-11-08, סבב 4, סקירת האבטחה LOW-3 וסקירת הקוד L4, L6, L7: compare שנענה ב-404 או ב-422 שומר מצב null בכוונה ("GitHub לא הצליח להשוות"); הסף של 500 נבדק אחרי כל תשובה, גם 404 וגם בדיקה שנכשלה, לפי ה-`x-ratelimit-remaining` שלה או של תשובת ה-fork; בדיקה שנכשלה (timeout, הפניה אחרי שינוי שם, חריגה) נכשלת רק ל-fork שלה, שומרת את המצב הקודם עם `attemptedAt` ועוברת לסוף התור, והריצה ממשיכה, ושלושה כשלי רשת ברצף עוצרים אותה; כל גוף תשובה נקרא כ-stream עם תקרה של 5MB, גם בלי Content-Length, ו-compare שעובר אותה נכשל רק ל-fork שלו – `page=2`, שבלי רשימת הקבצים, לא אומת מול התיעוד ולכן לא נוסף; שורות של ריפוזיטוריז שכבר אינם forks של המשתמש נמחקות; הסנכרון ו"בדיקה עכשיו" חולקים ריצה אחת; ו"בדיקה עכשיו" אומרת כמה forks לא נבדקו או שהבדיקה נעצרה מוקדם. `attemptedAt` הוא שדה בשורה בלי אינדקס, ולכן Dexie נשאר בגרסה 7.) | שדה ב-`Repo`; בדיקה בכל פתיחה של הלוח | הסנכרון כותב את `Repo` מחדש מה-API ולא היה שומר את השדה; לכל fork שתי בקשות (59 forks אצל המשתמש, בערך 120 בקשות ביום) |
| D58 | שמירה מהירה ופתיחה מיידית (2026-11-12, בקשת המשתמש בניסיון באתר האמיתי; עודכן אחרי סקירת הקוד, אחרי משוב המשתמש על ניסוח ה-popup ואחרי דיווחו על השהיה בפתיחתו) | ב-popup בדף ריפו (כל נתיב `github.com/<owner>/<repo>[/...]` שהבעלים בו אינו מקטע שמור של GitHub לפי page-detect, ו-`.git` בסוף השם יורד) מוצג קודם "הריפו הזה" (ובלכידה מתפריט ההקשר, "הריפו בקישור"): ריפו שלא בספרייה נשמר ב"שמירה בספרייה" בלחיצה אחת, בלי שאלה לאן. השמירה רצה ברקע, בהודעה `saved/quickSave` שרק דפי התוסף רשאים לשלוח ושעוברת שוב את כללי הזיהוי, עם הגבלה של כמה שמירות בדקה; הרקע שומר (save-by-name), מוודא שהשורה נכתבה, ורק אז פותח את הלוח פעם אחת ב-`#/repo/<owner>/<name>?saved=new`, גם אם ה-popup כבר נסגר. כשל חוזר עם סוג והודעה, וחסר טוקן מפנה להגדרות הטוקן. המצב נאמר במלואו: "הריפו הזה עוד לא שמור אצלך" או "הריפו הזה כבר שמור אצלך" עם סימן וי (ובלכידה מתפריט ההקשר "הריפו בקישור..."), ומתחתיו שורה שקטה אחת עם התיקיות והתגים, חתוכה בסופה ועם הטקסט המלא ב-title, כל שם מבודד (bdi). לריפו שבספרייה יש "עריכה" (הפרטים בלוח) ולצידו "הערות וקישורים", שפותח בתוך האמצע הנגלל, לקריאה בלבד, את ההערה (עם שבירות השורה ובכיוון האותיות שלה) ואת הקישורים (כותרת וכתובת; רק http ו-https נפתחים, בטאב חדש בלי opener). גם בפאנל ב-github.com שבב המצב אומר "שמור אצלך" או "לא שמור אצלך". שמירת הדף כקישור נשארת, מקופלת מתחת, בלי סימון מראש של ריפו הדף (הסימון המוקדם נשאר רק ב-`#/capture`). ה-popup מוגבל ל-600px: האמצע נגלל וכפתור הפעולה הראשי קבוע למטה. מהירות: הסקריפט הראשון של ה-popup קטן משישה kB ושולח מיד את אותה בקשת `capture/activeTab`, כך ש-service worker לא פעיל מתעורר בזמן ששאר ה-popup נטען (התשובה נבדקת בסכמה כשהיא מגיעה); עד שהמסגרת מצוירת מוצג ב-popup.html שלד מסגרת בלי טקסט, וגם בפתיחה הראשונה בלי שפה משוקפת השלד נשאר עד שההגדרות נקראות; אם החלק הראשי של ה-popup לא נטען או נכשל בהפעלה, במקום השלד מוצגת הודעה בשפת הדף ("החלון לא נטען...") מתוך קטלוג קטן של הסקריפט הראשון, וכך גם שגיאה בזמן שה-popup מצויר (onUncaughtError של שורש React); הכשל נרשם ביומן בשמו ובהודעתו, בלי טוקנים ובלי query של כתובות, ונמסר לדפדפן (reportError) כדי שיופיע ברשימת השגיאות של התוסף; השפה משוקפת ל-localStorage כמו ערכת הנושא, כך ש-theme-boot קובע lang ו-dir לפני הציור והמסגרת לא מחכה להגדרות; תשובה שהגיעה בזמן שהחלק הראשי נטען היא המצב הראשון; בדף ריפו נקרא רק הריפו הזה (לפי שם, עם הנתונים שלו ועץ התיקיות), וכל הספרייה רק כשטופס הקישור נפתח; בדף שאינו של ריפו כל הספרייה נקראת כשתשובת הטאב ידועה, או כבר אחרי 100ms בלי תשובה (service worker שמתעורר לאט), ותשובה מאוחרת של דף ריפו עוצרת את הקריאה הזו; ב-`#/capture` הספרייה נקראת מיד. גם "שמירת ריפו" בסרגל הצד פותחת את הפרטים מעצמה, בלי לקחת את הפוקוס, בלי להחליף ריפו שנפתח בינתיים ובלי למחוק טקסט שהוקלד. בראש הפרטים מופיעה השורה "נשמר עכשיו בספרייה" (או "כבר בספרייה"); הסימן עובר בפרמטר `saved` של ה-hash, נקרא פעם אחת ומוסר ממנו, ונשמר ב-state של הדף בלבד, בלי שינוי במסד (Dexie v7 קפוא). חלונית הפרטים: משטח soft, מסגרת עבה יותר ופס במצב "פעיל" עם "פרטי הריפו", שם הריפו וכפתור הסגירה. הכרטיס או השורה הפתוחים במצב "פעיל", עם רמז שאינו צבע (מסגרת כפולה בכרטיס, פס בתחילת השורה), ונגללים אל התצוגה רק כשנפתחו ממקום אחר (מהנתיב או משמירה) | לשאול תמיד לאן לשמור; לשמור מתוך ה-popup עצמו; לשמור את "נשמר עכשיו" במסד; צבע חדש לחלונית הפתוחה; לערוך הערה וקישורים בתוך ה-popup; לקרוא את הטאב ישירות מה-popup במקום דרך הרקע | המשתמש רוצה "לשמור ואחר כך לערוך" ולראות מיד מה נפתח. Chrome סוגר את ה-popup ברגע שהוא מאבד פוקוס, ולכן השמירה רצה ברקע. "פתוח בחלונית" הוא בדיוק המצב "פעיל" של D50, ולכן לא נוסף צבע. הסימן ב-hash לא משנה את סכמת המסד, ונקרא פעם אחת כדי שרענון או "אחורה" לא יחזרו עליו. "בספרייה" לבדו לא היה ברור למשתמש, והוא ביקש לראות את ההערות והקישורים בלי לפתוח את הלוח; העריכה נשארת בלוח. Chrome מציג popup רק באירוע ה-load שלו, שחיכה ל-600kB של סקריפט, ואחר כך ה-popup חיכה להגדרות ולקריאת כל הספרייה; בקשת הטאב נשארת בהודעה של הרקע, עם בדיקת השולח, ולכן היא רק נשלחת מוקדם יותר. קריאת כל הספרייה מחכה 100ms לתשובה מאוחרת, כי התשובה הרגילה מגיעה כ-20ms אחרי שה-popup מצויר, ודף ריפו חיכה אז לקריאה שנזנחה (10,000 ריפוזיטוריז: 83ms עד 188ms). המחיר שנשאר: דף ריפו שתשובת הטאב שלו מגיעה אחרי 100ms (service worker איטי) משלם על קריאת ספרייה שהוא אחר כך זונח, כי ביטול ההרשמה לא עוצר קריאה של IndexedDB שכבר רצה; קריאת הטאב מתוך ה-popup עצמו הייתה מבטלת את הניחוש, אבל היא נדחתה (ראו החלופות), ולכן הבקשה נשארת הודעה לרקע |
| D59 | הפאנל בדף ריפו ב-github.com (2026-11-12, בקשת המשתמש אחרי ניסיון ב-github.com כשהוא מחובר; עודכן אחרי סקירות הקוד והאבטחה של אותו יום) | הראש של הפאנל אומר מיד מה בספרייה. ריפו בספרייה: צ'יפ "בספרייה ✓" (בצבע ההדגשה, כמצב פעיל), "יש הערה" ראשון, (הוסר ב-D60: להערה יש עכשיו שורה משלה מתחת לראש) עד ארבע תיקיות ותגים בשורה אחת ואחריהם "+N" (רק מספר, בלי השמות של השאר), כפתור ראשי "עריכה בלוח", "הצגת הפרטים" ו"הסתרה". ריפו שלא בספרייה: "לא בספרייה", כפתור ראשי "שמירה בתוסף" ו"הסתרה", בלי פרטים; אחרי שמירה הראש עובר לראש של הספרייה (ניחוש, עד שהתשובה הבאה קובעת) והפרטים נפתחים מיד. כל עוד המצב לא ידוע או שנדחה, "הצגת הפרטים" נשאר, וכל עוד הפרטים פתוחים הכפתור שסוגר אותם נשאר. טקסט ההערה והקישורים רק אחרי "הצגת הפרטים", כמו ב-D56. (שונה ב-D60, 2026-11-13: השורה הראשונה של ההערה ועד 3 קישורים מוצגים מיד בשורה השנייה של הפאנל הסגור, ועד 500 התווים הראשונים של ההערה וה-hosts של הקישורים בכרטיס שנפתח בריחוף או בלחיצה; ההערה המלאה וכל הקישורים עדיין רק אחרי "הצגת הפרטים".) "הצגת הפרטים", "שמירה בתוסף" ו"עריכה בלוח" מהראש הסגור עוברים את שער הנראות (R5-L1). `annotations/state` מחזירה גם `summary`: עד 4 פריטים (תיקיות ותגים), `moreCount` ו-`hasNote` – רק מה שהראש מצייר (R5-M1). (שונה ב-D60: `hasNote` הוסר, ונוספו `noteStart`, `noteCut`, `links` ו-`linkCount`.) ה-summary יוצא רק בדלי משלו: עד 5 ריפוזיטוריז שונים בספרייה ללשונית בדקה (חזרה על אותו ריפו חינם); מעבר לו התשובה כוללת רק חברות ומצב fork, והראש מציג את המצב ו"הצגת הפרטים" בלי שמות. דלי החברות נשאר 20 ריפוזיטוריז ללשונית בדקה. התיקיות והתגים באים מרכיב אחד מאחורי קבוע אחד (`SHOW_SUMMARY_INLINE`), שמעביר אותם לראש הפרטים. הראש בגובה קבוע של 38px בכל מצב (76px מתחת ל-640px); הפאנל הסגור הוא הראש בלבד (ה-host בגובה 56px במקום 74px, ו-94px ב-400px), גם עם סיכום מלא ועם מצב שנדחה (נבדק ב-E2E, R5-L4) (שונה ב-D60: לריפו בספרייה עם הערה או קישורים הפאנל הסגור הוא הראש ושורת ההערה בגובה קבוע של 30px – ה-host בגובה 86px, ו-124px ב-400px; בלי הערה וקישורים, מחוץ לספרייה ובמצב שנדחה נשארים 56px ו-94px); שורת המצב לצד סיכום תופסת עד חצי מהשורה, כך ש"יש הערה" ו"+N" לא נחתכים. הפאנל וכפתור "הצגה" של דף מוסתר מיושרים לתוכן של GitHub (עד 1280px, 16px בצדדים ו-32px מרוחב חלון 1012px). העוגן: קישור הכותרת, ובלעדיו `#repo-title-component` רק כשהוא נושא את שם הריפו שב-URL (ואת הבעלים, אם הוא נושא בעלים; R5-L2); מכמה עותקים זה שהדף מצייר, ופאנל שכבר הוצב שומר את העוגן שלו כל עוד הוא בדף ומצויר. כל בקשה של `inject/context` מוגבלת ל-5 שניות, ובהתחלה היא נשאלת שוב עד חמש פעמים בכ-10 שניות | הראש של D56 (חברות ומצב fork בלבד; תגים ותיקיות רק אחרי "הצגת הפרטים"), ופאנל ברוחב מלא של החלון; או הודעה נפרדת לסיכום עם דלי משלה | בחירת המשתמש: "כשאני ב-GitHub אני רוצה שהתוסף יופיע ויראה לי למשל אם הריפו שמור, מה ההערות וכו'" – המצב, התיקיות והתגים מיד, וההערה בלחיצה אחת. המשתמש קיבל במפורש ש-GitHub יכול לקרוא את שמות התיקיות והתגים של הדף שהוא נמצא בו. סיכונים שנשארו, שהמשתמש קיבל: (R5-M1) סקריפט של github.com יכול לקרוא דרך חיפוש טקסט ובחירה את המצב, עד 4 שמות של תיקיות ותגים, את המספר שאחריהם ואת "יש הערה" (לא את ההערה) – עד 5 ריפוזיטוריז בספרייה ללשונית בדקה, יותר עם יותר לשוניות, ומחדש אחרי שה-worker נעצר; תוסף אחר שקורא את ה-root הסגור רואה את אותו דבר ולא יותר; (R5-L3) לחיצה אחת שנגנבה על "שמירה בתוסף" בראש שומרת ריפו שהדף בחר ופותחת את פרטיו, בגבולות התקציב (כתיבה ובקשת טוקן) ובכפוף לפערים המקובלים של שער הנראות |
| D60 | ההערה והקישורים בפאנל הסגור של דף ריפו (2026-11-13, בחירת המשתמש ב+ד אחרי ה-mockups) | לריפו בספרייה שיש לו הערה או קישורים, לפאנל הסגור יש שורה שנייה בגובה קבוע של 30px מתחת לראש, שמתחילה מתחת לשם המותג, לא נשברת ונחתכת: השורה הראשונה של ההערה שאינה ריקה (עד 160 תווים נכנסים ל-DOM, בכיוון של הטקסט שלה, ו"הערה:" לקוראי מסך), ואחריה עד 3 צ'יפים של קישורים לפי הכותרת (ה-host כשהכותרת ריקה), בלי `title` עם ה-host, ו-"+N" כשיש עוד קישורים. ריפו עם קישורים בלי הערה מציג רק את הקישורים, והערה בלי קישורים רק את ההערה; בלי שניהם אין שורה. צ'יפ פותח את הקישור מה-background (`links/open`) רק מלחיצה אמינה על host גלוי (`useSeen`), ודחייה או כשל נאמרים בשורת הסטטוס. ריחוף אמין של 250ms על ההערה (על host גלוי; ריחוף שנדחה שקט, בלי שורת סטטוס ובלי אבחון), או לחיצה, Enter או רווח (דרך `useSeen`, כמו כל פעולה של הפאנל הסגור), פותחים כרטיס: התווית "הערה", עד 500 התווים הראשונים של ההערה עם שבירות השורה ובכיוון שלה, ו-"…" עם השורה "ההמשך ב"הצגת הפרטים"" כשההערה ארוכה יותר; קו מפריד; התווית "קישורים", הקישורים עם ה-host שלהם (`bdi dir="ltr"`), שנפתחים באותו שער, ו"ועוד N". רק החלקים שיש להם תוכן. הטקסט של הכרטיס נכנס ל-DOM רק כשהוא פתוח. הכרטיס נסגר 200ms אחרי שהסמן עזב את ההערה ואת הכרטיס, ב-Escape (הפוקוס חוזר להערה), בלחיצה מחוץ לו, בגלילה של הדף (לא בגלילה בתוכו), בשינוי גודל החלון, בפתיחת הפרטים, במעבר אחורה או קדימה בהיסטוריה וכשהפאנל יורד מהדף; הוא לא נפתח כשהפרטים פתוחים, והשורה נשארת גם כשהם פתוחים, כדי שהדף לא יקפוץ פעם שנייה. הכרטיס הוא popover ידני (Popover API, `popover="manual"` – לא `auto`, שהיה סוגר את ה-popovers של GitHub) ב-top layer, כך שאלמנטים של GitHub לא מציירים מעליו, ב-`position: fixed` מתחת להערה, מיושר לקצה ההתחלה שלה (גם ב-RTL) ובתוך החלון; בלי Popover API הוא absolute בתוך הפאנל. הנתונים באים עם `annotations/state` בתוך דלי `names` הקיים (5 ריפוזיטוריז שונים ללשונית בדקה; מעבר לו אין summary ואין שורה), בלי הודעה חדשה ובלי לשאול את `annotations/get` או את `links/listByOwner` כשהפאנל עולה: `noteStart` (עד 500 התווים הראשונים של ההערה החיה, בלי הרווחים מסביב ועם שבירות השורה; null בלי הערה או כשהיא רק רווחים), `noteCut`, `links` (עד 3 קישורים חיים לפי סדר התצוגה של `links/listByOwner`, כל אחד מזהה, host וכותרת – לעולם לא ה-URL, הנתיב או ה-query; הסכמה דוחה host עם נתיב או query) ו-`linkCount`. `hasNote` הוסר, ו"יש הערה" יצא מהראש. Dexie נשאר בגרסה 7. ה-host של פאנל סגור עם שורת ההערה בגובה 86px (124px ב-400px: ראש של 76px ושורה של 30px), ובלעדיה 56px (94px), גם במצב שנדחה (נבדק ב-E2E). הכול מאחורי `SHOW_SUMMARY_INLINE`: כשהוא כבוי אין שורה, והפרטים מציגים את ההערה ואת הקישורים כמו קודם (עודכן 2026-11-13, אחרי סקירות הקוד והאבטחה: לחיצה על כרטיס שריחוף פתח מקבעת אותו – עזיבת הסמן כבר לא סוגרת אותו, ורק לחיצה על כרטיס קבוע סוגרת אותו (CR-H1); ההמתנה של 250ms מתחילה רק בתזוזה אמינה של עכבר או עט על ההערה, עם תנועה, ובסופה ההערה עדיין צריכה להיות תחת הסמן (`:hover`) וה-host צריך לעבור שוב את בדיקת הנראות (`hostRefusalOf`, בשקט); ריחוף שהדף גורם – גלילה או הזזה של ההערה אל מתחת לסמן שעומד, או מעבר מהיר על ההערה כש-`pointerout` חסום – לא פותח כלום (SR-M1, CR-M4, נבדק ב-E2E). כותרת שהיא כתובת עם נתיב, query, fragment או שם משתמש יוצאת לדף כ-host, גם של קישורים ששמורים כבר, ובלכידה מה-popup או מתפריט ההקשר יוצאים ממנה אותם חלקים סודיים כמו מה-URL (SR-M2); host ארוך מ-253 תווים יוצא כ-'', קישור אחר קישור, והתשובה לא נכשלת כולה (CR-L2, SR-L1). כשהמקום מתחת להערה קטן מ-120px והמקום מעליה גדול יותר, הכרטיס נפתח מעליה, ובכל מקרה הוא נגמר בתוך החלון ונגלל בתוכו (CR-M2). שגיאה של קישור בכרטיס נאמרת בשורת סטטוס של הכרטיס עצמו (CR-M1); כש-`showPopover` נכשל הכרטיס עובר לפאנל, ולא נשאר מוסתר כש-`aria-expanded` אומר שהוא פתוח (CR-L3); Escape נשמע בדף כבר בשלב ה-capture (CR-L4); ובזמן שהפרטים פתוחים ההערה מסומנת `aria-disabled`.) | הכול בשורה אחת של הראש (א); ההערה בלבד, בלי הקישורים (ג); הכרטיס לבדו, בלי שורה (ד) | בחירת המשתמש אחרי ה-mockups: אם יש הערה וקישור הוא רוצה לראות אותם, כדי להבין בשנייה מה הריפו עושה. סיכונים שנשארו, שהמשתמש קיבל: סקריפט של github.com יכול לקרוא דרך חיפוש טקסט ובחירה, מיד, את השורה הראשונה של ההערה ואת כותרות הקישורים של הריפו שבדף, ואחרי ריחוף גם את שאר 500 התווים ואת ה-hosts (בתוך דלי `names`); גובה ה-host אומר אם לריפו יש הערה או קישורים. ה-URL של קישור לא נכנס לדף לעולם (עודכן 2026-11-13, אחרי סקירת האבטחה: קישור שנשמר בלי כותרת משלו שומר את ה-host ככותרת, ולכן השורה מציגה את ה-host שלו מיד, לא רק בכרטיס (SR-L2); הכרטיס ב-top layer נמצא מחוץ למה ששער הנראות מודד (הוא מודד את ה-host), ואלמנט top layer מאוחר יותר – dialog של GitHub או popover של הדף – מצויר מעליו, כך שלחיצה גנובה על קישור בכרטיס פותחת קישור של המשתמש עצמו בלשונית חדשה, בתקציב `open` ובלי opener; והדף יכול למדוד את הקופסה של הכרטיס הפתוח, שגובהה רומז על אורך ההערה ומספר הקישורים (SR-L3). הסגירה בגלילה היא רק לגלילה שמגיעה ל-window: גלילה בתוך קופסה נגללת של הדף לא סוגרת, והדף יכול לעצור את האירוע. במודל של M3, renderer של github.com שנפרץ, השדות האלה לא מוסיפים כלום: `annotations/get` ו-`links/listByOwner` כבר נותנות בחינם את כל ההערה ואת ה-host והכותרת של כל קישור.) |
| D61 | סנכרון Gist (2026-11-19 עד 2026-11-21, בחירת המשתמש: בלי spike של S7, הענף השמרני של G7; מסך הגדרות בשלבים ומסך התנגשויות זו לצד זו) | Gist סודי אחד, מפוצל לחלקים לפי ישות תחת שמות קבועים, שנכתב ב-PATCH אחד ועד כ-4MB, עם הטוקן הקיים ובדיקה חיה בהפעלה הראשונה. `buildPayload` הוא הסריאליזציה היחידה, ומסנן הפרטיות רץ בתוכו: שם של ריפו פרטי, קישור אליו ומיפוי של List פרטית לא יוצאים; טקסט ההערות, שמות התגים והתיקיות כן יוצאים, והאזהרה לפני ההפעלה אומרת זאת. רשומות מתמזגות ב-LWW לפי (`updatedAt`, `deviceId`), והערות לפי version vector לכל הערה: עריכה מקבילה נשמרת כעותק התנגשות. לפני מחיקה גדולה הסנכרון עוצר ומבקש אישור על המספרים של תוכנית הכתיבה הסופית. שחזור מגיבוי מכבה קודם את הסנכרון, שומר גיבוי של המצב הנוכחי, ומגיע למכשירים האחרים בהפעלה הבאה בלי למחוק מה שהם הוסיפו. הסנכרון רץ 30 שניות אחרי שינוי, פעם בשעה ובפתיחת הדפדפן. בעקבות הניסיון החי: הערה בדף ריפו ב-github.com נשמרת לבד שנייה אחרי סוף ההקלדה (טקסט ריק לא נשמר לבד), והסטטוס נקרא "נשמר ב-Gist" | spike של S7 לפני הבנייה; קובץ אחד לכל הנתונים; בסיס משותף להערות במקום version vectors; מסך הגדרות בכרטיס אחד; עורך מיזוג להתנגשויות | המשתמש בחר בדרך השמרנית. שתי סקירות הראו שבסיס הערות יוצר עותקים מיותרים ומאבד עריכה בזמן ריצה, ולכן הוחלף ב-version vectors. נבדק מול GitHub האמיתי ב-2026-11-21: ה-Gist סודי, שם הריפו הפרטי לא נכתב, ושינוי הערה הוסיף revision אחד בדיוק 30 שניות אחרי השמירה. עדיין לא נבדק בין שני מחשבים או פרופילים (T8.11). מגבלות שהתקבלו: מכשיר שעוד לא יודע שריפו פרטי שולח קישור אליו פעם אחת, והוא נשאר בהיסטוריה של ה-Gist; מי שמחזיק בקישור ל-Gist יכול לקרוא את ההערות |
| D62 | שחזור אחרי מחיקת המידע המקומי (2026-12-24, אחרי התקרית של 2026-12-23; בחירת המשתמש בקנבס העיצוב) | כשהטוקן שמור ב-storage.local אבל אי אפשר לקרוא אותו, כי המפתח שלו ב-IndexedDB חסר (`readToken` מחזיר `unreadable`, `useAuthStatus` מחזיר `lost`), הלוח פותח במקום Welcome אשף שחזור בשלושה שלבים, "טוקן", "גיבוי" ו"סיום", ב-`#/onboarding` (גם הספרייה מפנה אליו). (1) הטוקן מחדש, עם "המידע של התוסף במחשב הזה נמחק", וטקסט לפי הסימון `gist.syncedOnce` ב-storage.local. הסימון נכתב אחרי סנכרון Gist מוצלח, שומר את ה-login של הפרופיל באותו רגע (`{ login }`) ואינו סודי. הטקסט שמבטיח גיבוי מופיע רק כשה-login בסימון שווה ל-login של הפרופיל השמור, שנקרא ישר מ-storage.local. מחיקת ה-Gist מוחקת את הסימון, וכיבוי הסנכרון לא. (2) בדיקה שלא כותבת כלום ב-GitHub או במידע (`gist/findBackup`): ה-Gist של הסנכרון, מתי נשמר, חמשת המונים ומספר הגרסאות (סכום הפריטים של `GET /gists/{id}/commits` בעמודים של 100, לפי rel="next", עד 5 עמודים, כי GitHub לא שולח שם rel="last"; כשאחרי 5 עמודים עדיין יש next, או כשעמוד נכשל או לא תקין, המספר לא ידוע), וכפתור אחד, "שחזור הכל", או "ממשיכים בלי לשחזר"; בלי הרשאת Gists, איך מוסיפים אותה ו"בדיקה שוב". "שחזור הכל" שולח `gist/restore`, והרקע הוא שמחליט: תחת הנעילה של הסנכרון הוא מסרב, עם קוד, כשהסנכרון כבר פועל, כשיש במכשיר רשומה כלשהי של מידע משתמש (גם tombstone, בכל טבלאות המידע), או כשאין Gist של סנכרון. אחרת הוא מצטרף ל-Gist הסנכרון הישן ביותר, בדיוק כמו ההפעלה, ואף פעם לא יוצר Gist. לפני ההצטרפות הוא שומר ב-storage.local את הסימון `gist.restoring = { gistId }`: הסנכרון הראשון שומר במכשיר את הרשומות של ה-Gist לפני הכתיבה ל-GitHub, וכשהכתיבה נכשלת (שגיאת שרת, חיבור שנפל, שלושה מרוצים, 403) הסנכרון כבה והרשומות נשארות. כל עוד הסנכרון כבוי והסימון מצביע על Gist הסנכרון הישן ביותר, הרשומות האלה לא נחשבות מידע של המכשיר: "שחזור הכל" רץ שוב ומסיים, והבדיקה וההחלטה לאן נוחתים רואות מכשיר ריק. שחזור או הפעלה שהסתנכרנו, שחזור שנעצר לפני שהגיעה רשומה, ומחיקת ה-Gist מוחקים את הסימון. לכן אין כאן אישור של "Gist סודי אינו פרטי": הוא רק מאמץ Gist קיים, ומכשיר ריק לא שולח אליו כלום משלו (`gist/enable` עדיין דורש את האישור). שלב 2 מציג את הגיבוי רק כשיש בו משהו שהשחזור מחזיר (מונה אחד מעל 0, או תגים על ריפוזיטוריז או תאריכי מעקב, שאין להם מונה), הסנכרון כבוי והמכשיר ריק. סנכרון שכבר פועל מריץ סנכרון עכשיו ופותח את הספרייה; מכשיר שיש בו מידע מקבל "במחשב הזה כבר יש מידע" וכפתור "פתיחת ההגדרות"; גיבוי חסר או ריק מקבל "לא מצאנו גיבוי". הסירובים של הרקע מובילים לאותם מסכים. בדיקה שמוצאת בוודאות שאין מה לשחזר (אין Gist של סנכרון ברשימה מלאה, או Gist שאין בו כלום) מוחקת את `gist.syncedOnce` ואת סימון השחזור, כדי שהספרייה תפסיק לומר שהגיבוי מחכה. אלה הכתיבות היחידות שלה, והן מקומיות; בדיקה שנכשלה, או רשימה שנעצרה לפני סופה, לא מוחקות כלום. (3) מה חזר, בלי הסוגים שחזרו מהם 0 (ובלי השורה בכלל כשלא חזר אף סוג שהיא מונה), והתאריך שבו הטוקן החדש יפוג. החלטה אחת קובעת לאן המשתמש נוחת (`restore/landing.ts`), מעובדות מקומיות שלא צריכות טוקן: טוקן אבוד במכשיר שיש בו רשומות הולך ל"חידוש הטוקן" ולא לאשף; טוקן אבוד בלי רשומות פותח את האשף בשלב 1; וטוקן מחובר, עם סנכרון כבוי, בלי רשומות, וסימון של אותו login, פותח ב-`#/onboarding` את האשף בשלב 2, שבודק שוב. במצב הזה הספרייה מציגה "הגיבוי שלכם מחכה ב-GitHub" עם "שחזור מהגיבוי" במקום "הגיבוי כבוי"; ההתראה מוסתרת כשהטוקן נדחה, מופיעה גם אחרי "ממשיכים בלי לשחזר", ונעלמת כשהסנכרון פועל. במכשיר שקיבל בינתיים רשומות משלו (למשל תג שנוסף ב-github.com אחרי המחיקה), כשהמצב של סנכרון ה-Gist לא זוכר אף סנכרון (`lastSyncedAt` ריק, כי המחיקה לקחה אותו; כיבוי ביד שומר אותו), מופיעה אותה כותרת עם "התגים, ההערות והקישורים שמורים ב-Gist הסודי שלכם. כדי להחזיר אותם לכאן, מפעילים את הגיבוי בהגדרות.", והכפתור "הפעלת הגיבוי" מוביל להגדרות, שם ההפעלה מציגה את האישור ומאמצת את ה-Gist. גם היא באה במקום "הגיבוי כבוי" ומוסתרת כשהטוקן נדחה. גם בחיבור במכשיר חדש הבדיקה רצה אחרי הטוקן, וכשיש גיבוי האשף עובר לשלב 2. 401 של GitHub כבר לא מכבה את סנכרון ה-Gist (`errors.gist.tokenRefused`), כך שאחרי חידוש הטוקן הגיבוי ממשיך לבד; 403 ו-404 מכבים כמו קודם. אחרי 401 כזה, ההתראה השעתית, הפעלת הדפדפן וה-debounce לא מריצים סנכרון עד שנשמר טוקן אחרי הכשל (לפי `verifiedAt` של הפרופיל, שכל שמירה של טוקן קובעת); "סנכרון עכשיו" רץ תמיד. הכשל מתוארך לרגע שבו הריצה טענה את הטוקן, כך שטוקן שנשמר בזמן ריצה עם הטוקן הקודם חדש ממנו, ו"סנכרון עכשיו" שמגיע בזמן שריצה אחרת מחזיקה את הנעילה עונה busy ורץ פעם אחת כשהיא נגמרת. זמן שמירה מאוחר מעכשיו (שעון שרץ קדימה) נחשב לא ידוע: כל דחייה נחשבת, והריצות האוטומטיות מחכות. שמירת טוקן בשלב הטוקן, כמו בחידוש, מריצה מיד את סנכרון ה-Gist כשהוא פועל. התאריך שבו הטוקן יפוג נקרא מהכותרת `github-authentication-token-expiration` של `GET /user`, בזכות הרשאת ה-host (GitHub לא חושף אותה ל-CORS), ונשמר בפרופיל (`expiresAt`, null לטוקן בלי תוקף); פרופיל ישן בלי התאריך שואל פעם אחת מהספרייה. מעל הספרייה, במסגרת של הבאנר של טוקן שנדחה: "הטוקן יפוג בעוד N ימים" בשבוע האחרון; "הגיבוי נעצר" כש-GitHub דוחה את הטוקן והסנכרון פועל, במקום התזכורת (כשהסנכרון כבוי, הבאנר של היום); ו"הגיבוי כבוי" כשכשל כיבה אותו, מוסתר כשהטוקן נדחה. דחייה של הטוקן נחשבת רק אם קרתה עם הטוקן הנוכחי, ב-`verifiedAt` של הפרופיל או אחריו, כך שמיד אחרי חידוש לא מופיעים "הגיבוי נעצר" או הבאנר של טוקן שנדחה בגלל כשל של הטוקן הקודם. הכפתורים מובילים ל"חידוש הטוקן" ב-`#/onboarding/renew` (גם הבאנר של טוקן שנדחה), ששומר את הטוקן, מסנכרן ומריץ את סנכרון ה-Gist כשהוא פועל, או להגדרות. הפעלה במכשיר בלי מידע משתמש לא שומרת גיבוי קבוע ריק (וגם לא גיבוי מתגלגל), כי בחירה בו ב"שחזור מגיבוי" הייתה מוחקת הכול. התזכורת לייצוא שהגיע זמנה מוסתרת רק כשסנכרון ה-Gist פועל בלי שגיאה מאז ההצלחה האחרונה, כי רק אז הגיבוי שומר את המידע (מגן המחיקה ההמונית ושגיאות אחרות משאירים אותו פועל אבל עוצרים אותו) | הוראות כתובות בלבד (טוקן חדש, סנכרון ראשון, ואז הפעלת הסנכרון בהגדרות); שחזור אוטומטי בלי לשאול כשנמצא Gist; כיבוי הסנכרון ב-401 כמו קודם; התזכורת לתוקף הטוקן רק בהגדרות | ב-2026-12-23 Chrome יצר מחדש ריק את ה-IndexedDB של התוסף, ו-storage.local נשאר. המפתח של הטוקן נמחק איתו, הלוח פתח ב-Welcome כאילו התוסף חדש, והמשתמש לא מצא לבד את הדרך חזרה, אף שהמידע היה שמור ב-Gist. הבדיקה לא כותבת כלום ב-GitHub או במידע, כדי שהגיבוי לא ישתנה לפני שהמשתמש בחר, והכפתור היחיד אומר מה יקרה. התנאים של השחזור נבדקים ברקע, תחת הנעילה, כי רק שם הם נכונים ברגע ההצטרפות. משתמש שלא שחזר מיד צריך דרך חזרה לגיבוי, גם אם בינתיים נוספו במכשיר רשומות, ושחזור שנעצר באמצע לא צריך לחסום את הניסיון הבא. התראה שמבטיחה גיבוי שאין חוזרת בלי סוף. דחייה ישנה שמופיעה אחרי חידוש מבלבלת, וריצה אוטומטית עם טוקן שנדחה רק חוזרת על אותו 401. 401 הוא בדרך כלל טוקן שפג, וחידוש שלו לא צריך הפעלה מחדש ביד. מה שעוד לא נבדק מול GitHub האמיתי: שהכותרת של התוקף נקראת מהתוסף (ב-E2E היא נקראת מהשרת המדומה רק בזכות הרשאת host לשרת, כמו ל-api.github.com). הדפדוף של commits נבדק מול GitHub האמיתי: יש בו רק rel="next", rel="first" ו-rel="prev", בלי rel="last", ועמוד אחד בלי Link כשכל הגרסאות נכנסות בו |
| D63 | התגים של המקור על ה-forks של המשתמש (2026-12-25, בקשת המשתמש; העיצוב בקנבס) | fork של המשתמש הוא ריפו פעיל בבעלותו ש-GitHub מסמן כ-fork. המקור שלו הוא הריפו ששמו המלא, באותיות קטנות, שווה ל-`parentKey` בשורת ה-`forkStatus` של ה-fork, ורק כשהוא בספרייה: שורה פעילה שמסומנת בכוכב, בבעלות המשתמש או שמורה בתוסף, אותו כלל של `isUnsorted` ו-`libraryReposOf` (כשיש כמה, ה-id הנמוך). מקור שיצא מהספרייה, למשל כשהכוכב הוסר, לא נותן ל-fork תגים ואין "פתיחת המקור", בלוח, ב-github.com ובחלון הקופץ. שינוי שם ב-GitHub משאיר את הקישור הישן, לפי השמות מבדיקת ה-fork האחרונה, עד הבדיקה הבאה (מקובל). רמה אחת בלבד: ה-fork מקבל את התגים של המקור עצמו, לא את מה שהמקור היה יורש. התגים של המקור מחושבים בזיכרון ולא נשמרים: לא ב-`repoTags`, לא בייצוא, לא בייבוא ולא ב-Gist, ו-Dexie נשאר באותה גרסה. ב-`RepoView` השדות `tags` ו-`tagIds` נשארים של ה-fork עצמו, ונוספו `inheritedTags`, `originalId`, `ownForks` (לפי השם המלא) ו-`shownTagIds`. `shownTagIds` משמש את סינון התגים (any, all, בלי תגים), את "לא ממוינים" ואת הצעות התגים, ושמות התגים של המקור נכנסים לטקסט החיפוש, כך שחיפוש וסינון לפי התג מוצאים גם את ה-fork; גם המונים של התגים בסרגל הצד סופרים אותו. ה-fork נשאר במקום שלו במיון ולא עובר ליד המקור. ניהול התגים ופעולות על כמה ריפוזיטוריז עובדים רק על התגים של ה-fork עצמו; הסרת תג מדלגת על fork שמקבל אותו רק מהמקור, עם סיבה משלה (`bulk.noOp.inheritedTag`). בכרטיס: קודם התגים של ה-fork, ואחריהם התגים של המקור במסגרת מקווקוות, עם title "מהמקור: {parent}" וקידומת נסתרת "מהמקור:"; שלושת המקומות ו-"+N" סופרים את שני הסוגים. הדגלים: "ה-fork שלך" על fork של המשתמש, "יש לך fork" על המקור, ו-"fork" על כל fork אחר. בפרטים: המקטע של ה-fork נקרא "המקור", ואחרי "בדיקה עכשיו" יש "פתיחת המקור". מתחת לתגים של ה-fork יש תיבה מקווקוות "מהמקור", עם התגים (אי אפשר להסיר אותם שם), "התגים האלה מגיעים מ-{parent}, ומשתנים יחד איתו." ו"עריכה במקור". השדה של התגים ב-fork נקרא "הוספת תג ל-fork", ו"עדיין אין תגים" לא מופיע כשהתיבה מוצגת. בפרטים של מקור שיש למשתמש fork שלו: מקטע "ה-fork שלך" במקום המקטע של ה-fork, עם השם, המצב ו"פתיחת ה-fork", וכשההגדרה פועלת, במקטע התגים "התגים האלה מופיעים גם על ה-fork שלך." ב-github.com: ה-badges בלשוניות של המשתמש ופרטי הפאנל מקבלים את התגים של המקור אחרי התגים של ה-fork, עם השם של המקור (`inherited`). הראש הסגור מקבל רק את מה שהוא מצייר, במקומות שהתיקיות והתגים של ה-fork משאירים מתוך ארבעה, ו-"+N" סופר את השאר. הם מקווקווים ולקריאה בלבד, "עדיין אין תגים" לא מופיע לידם, ו-"+ תג" מוסיף רק לתגים של ה-fork. בחלון הקופץ בדף של fork, התגים של המקור באים אחרי התגים שלו. בדף המקור "יש לך fork: {status}" הוא קישור ל-fork באותה לשונית, כשהתשובה נותנת את השם שלו (`upstreamFork.fullName`), רק כשהשם בצורה של שם ב-GitHub (login, ושם ריפו של `[A-Za-z0-9._-]` עד 100 תווים שאינו "." או ".."), וזה רק בתקציב השמות של הלשונית (R5-M1): `mayName` נשאל פעם אחת לכל מצב, והתשובה שלו משמשת גם את הסיכום; בלי השם הטקסט נשאר טקסט. ההגדרה `forkTags` ב-settings.v1 פועלת כברירת מחדל, במקטע "Forks" בהגדרות, אחרי המראה. היא חלה מיד בכל הלשוניות של הלוח וב-github.com (ה-background קורא אותה בכל בקשה; כשהקריאה נכשלת היא נחשבת כבויה, ושדה חסר נחשב פועל). כשהיא כבויה, כל fork מראה רק את התגים שלו, והקישור ל-fork נשאר. אחרי הבדיקה האחרונה (2026-12-25): "התגים האלה מופיעים גם על ה-fork שלך." מופיע רק כשלמקור יש תגים; בתצוגה המקדימה של הסרת תג, fork שהמקור שלו בבחירה ומאבד את התג נספר כמי שאין לו את התג (`lacks-tag`), כי אחרי ההסרה הוא כבר לא מראה אותו; החלון הקופץ קורא את הדף עם התגים של המקור כבויים עד שההגדרות השמורות מגיעות, כך שהם לא מופיעים לרגע כשההגדרה כבויה; ושם משתמש ב-GitHub מתקבל רק באותיות ASCII, בשני הכללים של ה-login ובהודעות הייבוא מבעלים (עם הדגל `u`, הדגל `i` נותן ל-U+017F ול-U+212A להתאים ל-[a-z]). | להעתיק את התגים של המקור ל-fork (שורות ב-`repoTags`); או להציג אותם בלי שהחיפוש והסינון ימצאו את ה-fork; או לקבל גם מקור שאינו בספרייה | בקשת המשתמש מ-2026-12-25: חיפוש וסינון לפי תג חייבים למצוא גם את ה-fork. העתקה הייתה מתפצלת מהמקור אחרי כל שינוי, נכנסת לייצוא ול-Gist ודורשת גרסת DB חדשה, וחישוב בזיכרון תמיד נכון. רמה אחת מונעת שרשראות ומעגלים. רק מקור שבספרייה נותן תגים, כך שריפו שהמשתמש עזב לא ממשיך לתייג את ה-fork. המסגרת המקווקוות מבדילה בין תג שאפשר להסיר כאן לבין תג שמשתנה במקור. השם של ה-fork בדף המקור הוא שם של ריפו נוסף, ולכן הוא בתקציב השמות |
| D64 | העיצוב החדש של הספרייה והפרטים (2026-12-25, בקשת המשתמש; העיצוב בקנבס, ה-stills של r19 ו-r25) | העיצוב החדש פועל כברירת מחדל, ו"חזרה לעיצוב המקורי" מחזירה את העיצוב של היום בלחיצה אחת, מההגדרות ומהתפריט העליון של הספרייה (כפתור המחוונים בשורת המותג); "מעבר לעיצוב החדש" בכותרת של העיצוב המקורי ובהגדרות מחזיר אליו. ההגדרה `look: 'new' \| 'original'` ב-settings.v1 (z.enum, ברירת המחדל 'new') שייכת למכשיר בלבד: היא לא בייצוא, לא בייבוא ולא ב-Gist. היא משוכפלת ל-localStorage בשם `ro.look`, ו-`data-look` נקבע על `<html>` לפני הצביעה הראשונה, כך שהעיצוב לא מתחלף מול העיניים. הגדרה אחת חלה על הלוח, על החלון הקופץ ועל github.com; בשלב הזה רק הלוח מצויר מחדש, והחלון הקופץ ו-github.com יבואו ב-PRs הבאים (T11.09). שינוי העיצוב לא משנה מידע. בלוח צוירו מחדש סרגל הצד (בסדר של היום: הספרייה, התצוגות, התיקיות, הבעלים והתגים), הראש עם שלושה מספרים שמחושבים רק מרשומות אמיתיות, סרגל הסינון, רשת הפוסטרים, גיליון הפרטים, התזכורת של היום והפעולות המהירות. לכל ריפו כריכה שמחושבת מהשם שלו (SVG, בלי תמונות), ו-fork של המשתמש מקבל את הכריכה של המקור, הפוכה. התזכורת של היום היא הריפו שהמעקב שלו באיחור או להיום: הכרטיס הראשון ברשת, ברוחב של שתי עמודות, עם המילים של היום ("מעקב: היום, 14:00"), הסיבה, ו-"פתיחה ב-GitHub", "שינוי" (או "דחייה" כשהמעקב כבר הגיע) ו-"בוצע"; רק מעקב באיחור מקבל את צבע ההדגשה. לכל כרטיס אחר יש פעולות מהירות (פתיחה ב-GitHub, התגים, עוד) שמופיעות כשהעכבר מעליו וכשהפוקוס בתוכו, ונכנסות לסדר הטאב רק בכרטיס שבסדר הטאב; אין פעולה שאפשר להגיע אליה רק בעכבר. מה שלא צויר מחדש מוצג כמו היום בתוך `.rn-bridge` (חלקים) או `.rn-legacy` (מסלולים), כך שכל מה שהספרייה והפרטים עושים היום נשאר זמין. ה-CSS החדש נמצא רק תחת `[data-look='new']` או `.rn-*`, עם טוקנים `--rn-*` ומאפיינים לוגיים בלבד. אין backdrop blur בכרטיסי הרשת, שגוללת 10,000 כרטיסים; רק הלוח של התזכורת מטושטש. כל יעד הוא לפחות 44 על 44, הפוקוס גלוי ב-3:1, והטקסט ב-AA, גם על הזכוכית מעל הצבעים הבהירים והכהים ביותר של הכריכות. הגיליון מחזיר את הפוקוס בסגירה, כמו היום. הטסטים הקיימים בודקים את העיצוב המקורי (ה-fixture `look` ב-E2E הוא 'original'), והפרויקט `chromium-new-look` מריץ את `grid-scroll.spec.ts` ואת הספקים של העיצוב החדש. | להחליף את העיצוב של היום בלי דרך חזרה; או להשאיר את העיצוב החדש לבחירה בלבד; או לשמור את הבחירה בייצוא וב-Gist | בקשת המשתמש: העיצוב החדש כברירת מחדל, לחיצה אחת חזרה למקורי, המידע לא משתנה, הספרייה והפרטים קודם. הבחירה שייכת למכשיר, כי המראה תלוי במסך ובדפדפן. הגשר שומר על כל היכולות בזמן שהחלקים מצוירים מחדש אחד אחד. |

**סטיות מכוונות מהבריף:**
1. ייצוא וייבוא JSON הוקדמו ל-Phase 3 (D22), כדי לקיים את "מהיום הראשון".
2. נוספו שני spikes, S6 ו-S7 (D25).
3. הבריף מניח ש-`chrome.alarms` שורדים הפעלה מחדש. ההנחה סומנה A1, והתכנון לא מסתמך עליה: `ensureAlarms` ו-catch-up בכל הפעלה.
4. `notifications` הוגדרה הרשאה אופציונלית, ונוספה `unlimitedStorage` [הנחה — לאימות: A14].
5. ייבוא Lists קיימות כתיקיות (קריאה בלבד) הוקדם ל-Phase 4. הוא תלוי ב-S1.
6. E2E רץ ב-CI כ-job לא-חוסם, עד שיתייצב.
7. הנעילה של הסנכרון כוללת fallback מבוסס TTL, למקרה ש-Web Locks לא זמין בכל ההקשרים [הנחה — לאימות: A19].

---

## 5. שלבי ביצוע

### 5.0 כללי הנדסה (Engineering rules) – חלים על כל שלב, בנוסח המקורי

- **ER-1:** TDD: write tests first (RED), minimal implementation (GREEN), refactor; 80% minimum coverage.
- **ER-2:** Many small files: 200-400 lines typical, 800 max; organize by feature/domain, not by type; functions under 50 lines; no deep nesting.
- **ER-3:** Immutability always (never mutate objects/arrays).
- **ER-4:** No console.log in production code; proper try/catch error handling; input validation with Zod.
- **ER-5:** No hardcoded secrets; environment variables / user-provided tokens only.
- **ER-6:** Conventional commits (feat:, fix:, refactor:, docs:, test:, chore:); never commit to main directly; PRs require review; all tests pass before merge.
- **ER-7:** Phase 1 must include: git init, .gitignore, tooling (WXT, TS strict, ESLint, Prettier, Vitest, Playwright), GitHub Actions CI (lint + typecheck + unit tests + build for all three browsers), MIT or similar OSS license placeholder.
- **ER-8** (מ-CLAUDE.md של המשתמש): No emojis in code, comments, or documentation.

**Definition of Done לכל שלב** (שער לפני merge):
- [ ] הבדיקות נכתבו לפני המימוש: ב-git, ה-commits מסוג `test:` קודמים ל-`feat:` של אותו מודול (ER-1). מומלץ להפעיל את הסוכן tdd-guide בכל משימה מסוג RED→GREEN.
- [ ] כיסוי של לפחות 80% (statements, branches, functions, lines) על `src/features/**` ו-`src/shared/**` (ER-1).
- [ ] אין קובץ מעל 800 שורות (היעד 200–400), אין פונקציה מעל 50 שורות, ועומק הקינון לכל היותר 4 – נאכף ב-ESLint (ER-2).
- [ ] אין מוטציות: `functional/immutable-data` וטיפוסי `readonly` (ER-3).
- [ ] אין `console.log`; שגיאות מטופלות ב-try/catch עם סוגי שגיאה מוגדרים; Zod בכל גבול חדש של השלב (ER-4).
- [ ] אין סודות בקוד, בבדיקות או ב-fixtures, ו-gitleaks נקי (ER-5).
- [ ] ענף ייעודי, Conventional Commits, PR עם סקירה (הסוכן code-reviewer; ב-P2, P7, P8 ו-P9 גם security-reviewer), ו-CI ירוק לפני merge (ER-6).
- [ ] אין emojis (ER-8).

---

### Phase 0 — Spikes (Low–Medium · 6–8 שעות)

- **מטרה:** לסגור את אי-הוודאויות שמעצבות את מודל ההרשאות, את ה-write-back ל-Lists ואת הסנכרון, לפני שכותבים קוד מוצר.
- **תלויות:** אין. (עודכן 2026-11-03) ה-repo כבר קיים, ו-`.gitignore` כבר כולל את הדפוסים של T0.01, עוד לפני שקיים `.env`. השלב רץ בענף `chore/p0-spikes`.
- **צעדים:**
  1. `.gitignore` מינימלי (בוצע 2026-11-03) ו-`.env.example` (שמות המשתנים בלבד).
  2. helper משותף: `spikes/lib/gh.ts`.
  3. שבעה סקריפטים וסקריפט ניקוי.
  4. [ידני] המשתמש יוצר טוקנים עם תפוגה של 7 ימים. הוא מריץ קודם את הסקריפטים שרק קוראים, ואחר כך את אלה שמבצעים מוטציות. הוא ממלא את היומן ומבטל את הטוקנים.
  5. הכרעה בשערי ההחלטה G1–G7, ועדכון של סעיף 4 ושל השלבים התלויים.
- **קבצים:** `spikes/lib/gh.ts`, `spikes/cleanup.ts`, `spikes/s1-lists-token-permissions.ts`, `spikes/s2-lists-autostar-replace-all.ts`, `spikes/s3-lists-secondary-limit.ts`, `spikes/s4-user-repos-private-permission.ts`, `spikes/s5-graphql-overlimit.ts`, `spikes/s6-rest-fields-etag.ts`, `spikes/s7-gist-limits.ts`, `spikes/out/` (ב-`.gitignore`), `.env.example`, `.gitignore`.
- **הרצה:** `node spikes/<file>.ts`, אם גרסת Node תומכת ב-type stripping [הנחה — לאימות: A23]; אחרת `npx tsx spikes/<file>.ts`. אין תלויות – רק `fetch` הגלובלי.
- **בדיקות קודם:** spikes הם קוד זריקה שלא נשלח למשתמשים, ולכן הם פטורים מ-TDD (ER-1 חל על קוד המוצר). במקום זה, כל סקריפט שמבצע מוטציות רץ קודם ב-`--dry-run` ומדפיס את התוכנית – זו "הבדיקה הראשונה" שלו.
- **כללי בטיחות (חובה):**
  - טוקנים רק ממשתני סביבה (`.env`, ב-`.gitignore`), עם תפוגה של 7 ימים וביטול בסוף השלב.
  - `--dry-run` הוא ברירת המחדל; מוטציות נשלחות רק עם `--confirm`.
  - שמות הבדיקה מתחילים ב-`zz-spike-`, ורשימות בדיקה תמיד `isPrivate: true`.
  - ניקוי ב-`finally`, ובנוסף `spikes/cleanup.ts` עצמאי.
  - הפלט נכתב ל-`spikes/out/*.json`, ש-`.gitignore` מתעלם ממנו.
  - ביומן ב-PRD נרשמות רק תשובות בוליאניות והרשאות – לא handle ולא מספרים של החשבון.
  - S3 שלב B רץ רק באישור מפורש של המשתמש, כדי לא לבזבז את תקציב ה-content-creating.
  - ESLint מוחרג עבור `spikes/`.
- **טוקני ה-spike** (ב-`.env.example`):
  - `SPIKE_TOKEN_FG_STARRING`: Starring R/W, ריפוזיטוריז ציבוריים.
  - `SPIKE_TOKEN_FG_ALL_ACCOUNT`: כל הרשאות ה-Account ב-R/W, כדי לבודד את ההרשאה של S1.
  - `SPIKE_TOKEN_FG_REPOS_PUBLIC`
  - `SPIKE_TOKEN_FG_REPOS_META`: All repositories + Metadata: Read.
  - `SPIKE_TOKEN_FG_REPOS_CONTENTS`: גם Contents: Read.
  - `SPIKE_TOKEN_FG_GISTS`
  - `SPIKE_TOKEN_CLASSIC_USER`: scope `user` בלבד.
  - `SPIKE_TEST_REPO`: ריפו ציבורי שהמשתמש לא סימן, למשל `octocat/Spoon-Knife`.
- **קבלה:**
  - לכל spike יש תשובה ביומן, או "לא חד-משמעי" עם ברירת מחדל שמרנית.
  - אין שאריות `zz-spike-*` ב-GitHub, ומצב הכוכב של ריפו הבדיקה שוחזר.
  - הטוקנים בוטלו.
  - היומן לא מכיל handle ולא מספרים של החשבון.
- **כללי הנדסה בשלב:** ER-5 (טוקנים רק מ-env) ו-ER-8. (עודכן 2026-11-03) ה-repo כבר קיים, ולכן ER-6 חל כבר כאן: ענף `chore/p0-spikes`, commits מסוג `chore:` ו-`docs:`, ו-PR בסוף השלב עם הסקריפטים והיומן.

#### יומן Spikes (Spike Log)

| ID | שאלה | מקור אי-הוודאות | סקריפט | שיטה | תשובה | תאריך | שער | שלבים תלויים |
|---|---|---|---|---|---|---|---|---|
| S1 | איזו הרשאת fine-grained, אם בכלל, מאפשרת לקרוא ולכתוב Lists? | [דוח §1] (yutkat: fine-grained נדחה, נדרש classic `user`), [GNF Q2] | `s1-lists-token-permissions.ts` | מטריצה של 3 טוקנים (FG_STARRING, FG_ALL_ACCOUNT, CLASSIC_USER) מול 5 פעולות: קריאת `viewer.lists`, `createUserList` (רשימה פרטית), `updateUserList`, `updateUserListsForItem`, `deleteUserList`. אם רק FG_ALL_ACCOUNT מצליח – בידוד ידני של ההרשאה | טרם הורץ: דורש טוקני spike והרצה אמיתית של המשתמש (T0.12, T0.14). ברירת מחדל זמנית לפי הענף השמרני של G1: ייבוא Lists ב-P4 מותנה בטוקן classic שהמשתמש סיפק, ואחרת מדלגים עליו; מוטציות Lists ב-P9 רק דרך משבצת classic `user` נפרדת (T9.02). | – | G1 | P4 (ייבוא), P9 |
| S2 | האם `updateUserListsForItem` מסמן בכוכב? האם `listIds` הוא replace-all? האם unstar מוציא ריפו מהרשימות? | [דוח §1]; [GNF Q2] ("should be tested") | `s2-lists-autostar-replace-all.ts` | בודקים `viewerHasStarred` לפני ואחרי הוספה לרשימה פרטית A. אחר כך שולחים `[B]` בלבד ובודקים את החברות. אחר כך unstar ובודקים את החברות שוב. בסוף ניקוי ושחזור מצב הכוכב (בודק גם את A9 ו-A10) | טרם הורץ: דורש טוקני spike והרצה אמיתית של המשתמש (T0.12, T0.14). ברירת מחדל זמנית לפי הענפים השמרניים של G2: אלגוריתם ה-union (חובה בכל מקרה); ריפוזיטוריז בבעלות שלא בכוכב מוחרגים תמיד מה-write-back; ב-preview של bulk unstar מוצגת אזהרה שה-unstar עלול להוציא את הריפו מרשימות. | – | G2 | P6 (אזהרת unstar), P9 |
| S3 | האם מוטציות של Lists נספרות במגבלת ה-content-creating (בערך 80 לדקה ו-500 לשעה)? | [דוח §6], [GNF Q10] | `s3-lists-secondary-limit.ts` | שלב A: עד 20 מוטציות toggle בקצב 1 לשנייה, ורישום של `rateLimit { cost remaining resetAt }`, כותרות `x-ratelimit-*` ושגיאות. שלב B (רק עם `--burst` ואישור מפורש): 85 מוטציות בדקה | טרם הורץ: דורש טוקני spike והרצה אמיתית של המשתמש (T0.12, T0.15). ברירת מחדל זמנית לפי G3 לתשובה לא חד-משמעית: 60 מוטציות לדקה ו-450 לשעה. | – | G3 | P9 |
| S4 | איזו הרשאה צריך ל-`GET /user/repos` כדי לקבל גם ריפוזיטוריז פרטיים? האם `GET /user` עובד? | [דוח §6] ("לא נבדקה"); [הנחה — לאימות: A22] | `s4-user-repos-private-permission.ts` | קריאה בלבד, עם 3 טוקנים: Public; All + Metadata; All + Metadata + Contents. בודקים: האם הוחזרו רשומות עם `private: true` ועם `fork: true`, והאם `GET /user` הצליח | טרם הורץ: דורש טוקני spike והרצה אמיתית של המשתמש (T0.12, T0.13). ברירת מחדל זמנית לפי G4: ה-onboarding ו-`verify-token` מבקשים את הסט הרחב מטבלה 3.9, All repositories + Metadata: Read + Contents: Read, עד ש-S4 יראה אם Contents נחוץ. | – | G4 | P2 |
| S5 | האם `isOverLimit` נדלק בחשבונות גדולים? | [דוח §1], [GNF Q3] (נצפה `false` בחשבון שנבדק במחקר) | `s5-graphql-overlimit.ts` | קריאה בלבד: `viewer { starredRepositories(first: 1) { totalCount isOverLimit } }` מול ספירת REST (Link `rel="last"` עם `per_page=1`). נרשמת תשובה בוליאנית בלבד | טרם הורץ: דורש טוקני spike והרצה אמיתית של המשתמש (T0.12, T0.13). ברירת מחדל זמנית לפי הענף השמרני של G5: GraphQL `starredRepositories` לא משמש לקורפוס, הבדיקה הזולה של `totalCount` מבוטלת, והכול דרך REST עם Link pagination. | – | G5 | P2 |
| S6 (נוסף) | האם רשימות REST מחזירות `node_id`, `parent`, `topics`, `private`? האם תשובת 304 נספרת במגבלה? מה המשמעות של `since`? | [הנחה — לאימות: A4–A7] | `s6-rest-fields-etag.ts` | קריאה בלבד, תחת `X-GitHub-Api-Version: 2026-03-10`: נוכחות שדות, `If-None-Match` על עמוד 1, `x-ratelimit-remaining` לפני ואחרי, ו-`since` מול `pushed_at`/`updated_at` | טרם הורץ: דורש טוקני spike והרצה אמיתית של המשתמש (T0.12, T0.13). ברירת מחדל זמנית לפי הענפים השמרניים של G6: `nodeId` הוא nullable, ו-P9 מוסיף backfill לפני write-back; `parent`/`source` לא מוחזרים (T11.06 עם קריאות פר-ריפו); בלי בקשות מותנות, והאינקרמנטלי מסתמך על `highWaterMark` בלבד; reconcile מלא של הריפוזיטוריז בבעלות בכל ריצה, בלי `since`. | – | G6 | P2, P9, P11 |
| S7 (נוסף) | מה גבולות ה-Gist (קובץ גדול → `truncated`)? האם "Gists: Read and write" ב-fine-grained מספיק? האם Gist סודי נגיש בלי אימות? | [דוח §2] (BGSM מבקש Gists R/W); [הנחה — לאימות: A11, A12] | `s7-gist-limits.ts` | Gist סודי `zz-spike` עם קבצים של 0.5, 1, 2 ו-5 MB. קריאה חוזרת, `raw_url`, קריאה בלי אימות, ומחיקה | טרם הורץ: דורש טוקני spike והרצה אמיתית של המשתמש (T0.12, T0.14). ברירת מחדל זמנית לפי הענפים השמרניים של G7: פיצול ה-payload לפי ישות וקריאה דרך `raw_url`; Gist sync דורש טוקן classic עם scope `gist` במשבצת נפרדת (כמו D10); אזהרת "סודי אינו פרטי" נשארת, ושמות של ריפוזיטוריז פרטיים לא נכנסים ל-payload. | – | G7 | P8 |

**שערי החלטה:**
- **G1 (S1):**
  - fine-grained מצליח לקרוא ולכתוב → טוקן אחד, וההרשאה המינימלית שנמצאה נכנסת לטבלה 3.9.
  - רק קריאה מצליחה → ייבוא Lists ב-P4 עם הטוקן הרגיל, והמוטציות דרך משבצת classic `user` נפרדת (T9.02).
  - גם הקריאה נכשלת → הייבוא ב-P4 מותנה בכך שהמשתמש סיפק טוקן classic, ואחרת מדלגים עליו.
- **G2 (S2):**
  - המוטציה מסמנת בכוכב → ריפוזיטוריז בבעלות שלא בכוכב מוחרגים כברירת מחדל, ומותרים רק ב-opt-in עם אזהרה.
  - המוטציה לא מסמנת, אבל נכשלת לריפו שלא בכוכב → הם מוחרגים תמיד.
  - בכל מקרה, אלגוריתם ה-union נשאר חובה, כי הוא בטוח גם עם replace-all וגם בלעדיו.
  - unstar מוציא ריפו מרשימות → אזהרה ב-preview של bulk unstar.
- **G3 (S3):**
  - המוטציות נספרות, או שהתשובה לא חד-משמעית → 60 לדקה ו-450 לשעה.
  - לא נספרות → 120 לדקה, בתוך תקציב ה-secondary של GraphQL: 2,000 נקודות לדקה, 5 נקודות למוטציה [GNF Q10].
- **G4 (S4):** הסט המינימלי שמחזיר ריפוזיטוריז פרטיים נכנס להוראות ה-onboarding ול-`verify-token`.

> **הערת עורך (המתאם):** הנוסח המקורי של סוכן התכנון לשערים G5–G7 ולפתיח של Phase 1 (עד פריט ה-E2E `dashboard-smoke.spec.ts`) לא הגיע בשלמותו. הקטע שלהלן, עד הסימון "סוף הקטע המשוחזר", שוחזר על ידי המתאם מתוך שאר התוכנית: שורות S5–S7 ביומן ה-spikes, סעיפים 3.3, 3.5, 3.7, טבלת ברירות המחדל (סעיף 4) ומשימות T1.01–T1.16. התוכן נגזר מהתוכנית עצמה ולא מוסיף החלטות חדשות.

- **G5 (S5):**
  - `isOverLimit === false` וספירת GraphQL (`totalCount`) שווה לספירת REST → REST נשאר מקור הקורפוס (D13), ומותר להשתמש ב-`totalCount` כבדיקה זולה (נקודה אחת) של "האם נוסף משהו" לפני סנכרון אינקרמנטלי.
  - `isOverLimit === true`, או שהספירות לא תואמות → GraphQL `starredRepositories` לא משמש לקורפוס בכלל, הבדיקה הזולה מבוטלת, והכול דרך REST עם Link pagination; נרשמת רשומת אבחון אם החשבון חוצה את הסף שזוהה.
- **G6 (S6):**
  - `node_id` מוחזר בתשובות הרשימה → נשמר כ-`Repo.nodeId` כבר בסנכרון (3.3), ומשמש כ-`itemId` ב-P9. לא מוחזר → P9 מוסיף צעד backfill שמביא מזהי GraphQL ב-batches (aliases, עד 100 לשאילתה) לפני כל write-back, ו-`nodeId` הופך ל-nullable בסכמה (ואז `Repo.nodeId`, האינדקס `nodeId` בטבלת `repos` ו-`repoRefs` ב-`ExportFile` – כולם בסעיף 3.3 – מתעדכנים ל-nullable).
  - `parent`/`source` לא מוחזרים (הציפייה) → מידע upstream ל-forks נשאר later (T11.06) ודורש קריאות `GET /repos/{owner}/{repo}` פר-ריפו תחת תקציב. מוחזרים → T11.06 ללא קריאות נוספות. (2026-11-08: T11.06 הוקדם ונבנה לפי הענף הזה, עם בקשת compare נוספת לכל fork – D57.)
  - תשובת 304 לא נספרת במגבלה הראשית ו-ETag יציב → הסנכרון האינקרמנטלי שולח `If-None-Match` על עמוד 1 (3.5). נספרת, או ETag לא יציב → בלי בקשות מותנות; האינקרמנטלי מסתמך על `highWaterMark` בלבד.
  - `since` ב-`/user/repos` פירושו "עודכנו אחרי" לפי `updated_at` → משמש כאופטימיזציה לסנכרון הריפוזיטוריז בבעלות (3.5). המשמעות לא ברורה → reconcile מלא של הריפוזיטוריז בבעלות בכל ריצה (בדרך כלל עמודים בודדים).
- **G7 (S7):**
  - קבצים עד הגדלים שנבדקו חוזרים עם `truncated: false`, וההרשאה fine-grained "Gists: Read and write" מספיקה → Gist סודי יחיד עם `repo-organizer.sync.json` (3.7). קובץ של 1 MB ומעלה חוזר `truncated: true` או דורש `raw_url` → פיצול ה-payload לפי ישות (`tags.json`, `notes.json`, `folders.json`, ...) וקריאה דרך `raw_url`, עם שומר גודל שמזהיר ב-80% מהגודל הקטן ביותר שעבד.
  - ההרשאה fine-grained ל-Gists נדחית → Gist sync דורש טוקן classic עם scope `gist` במשבצת טוקן נפרדת (כמו D10), או שהתכונה מושבתת.
  - Gist סודי נקרא בלי אימות לפי ה-URL → אזהרת "סודי אינו פרטי" (3.7, R12) נשארת, ושמות של ריפוזיטוריז פרטיים לא נכנסים ל-payload. לא נקרא בלי אימות → האזהרה נשארת בכל זאת, בנוסח מרוכך, כי ההתנהגות עשויה להשתנות.

### Phase 1 — Scaffold + CI (Medium · 10–16 שעות)

- **מטרה:** שלד הפרויקט עם כל הכלים, אכיפה מכנית של כללי ההנדסה, ו-CI ירוק – לפני הפיצ'ר הראשון (ER-7).
- **תלויות:** P0 הושלם (היומן מלא, הטוקנים בוטלו). הנחות A2, A24, A26, A34.
- **צעדים:**
  1. הרחבת `.gitignore` ו-`git init -b main` (בוצע 2026-11-03).
  2. commit bootstrap יחיד על `main` (בוצע 2026-11-03). P1 מתחיל בענף `chore/p1-scaffold` מ-`main` (D33).
  3. scaffold של WXT + React + TypeScript ב-pnpm, עם `srcDir: 'src'` ו-`manifestVersion: 3` לכל הדפדפנים.
  4. `tsconfig.json` strict וסקריפט `typecheck`.
  5. ESLint לפי D36, איסור ייבוא של `features/auth` מה-content script, והחרגה של `spikes/`; Prettier.
  6. Tailwind בלוח הבקרה, עם utilities לוגיים בלבד (RTL/LTR).
  7. Vitest + fake-indexeddb + msw, וספי כיסוי של 80 על `src/features/**` ו-`src/shared/**`.
  8. תשתית משותפת ב-RED→GREEN: `logger`, `result`, `clock`, `use-debounce`, i18n (en/he, `direction`).
  9. entrypoints: `background.ts` (לחיצה על האייקון פותחת את `dashboard.html`), `dashboard/` (מסך עם מתג שפה), `options/` (הפניה).
  10. Playwright עם persistent context, fixtures לשליפת ה-extension id ובדיקת smoke ללוח.
  11. husky, lint-staged ו-commitlint, ו-pre-commit שחוסם commit על `main`.
  12. GitHub Actions CI בשלושה jobs, בתוך המכסה החינמית (D55): checks (lint, typecheck, unit + כיסוי, gitleaks), build לשלושת הדפדפנים עם `web-ext lint`, ו-E2E לא-חוסם; ו-Dependabot חודשי.
  13. repo פרטי ב-GitHub ו-push של `main` (בוצעו 2026-11-03); push של הענף. בלי branch protection (D55).
  14. (סבב 4) בסיס העיצוב "קטלוג" (D50): ערכה בהירה וכהה (D51), הפונטים בחבילה עם `font-src 'self'` (D54), וכלל `react/jsx-no-literals` (D36).
- **קבצים:** `.gitignore`, `LICENSE`, `package.json`, `pnpm-lock.yaml`, `wxt.config.ts`, `tsconfig.json`, `eslint.config.js`, `.prettierrc.json`, `vitest.config.ts`, `playwright.config.ts`, `commitlint.config.js`, `.husky/pre-commit`, `.husky/commit-msg`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `src/entrypoints/background.ts`, `src/entrypoints/dashboard/{index.html,main.tsx,App.tsx,routes.tsx}`, `src/entrypoints/options/{index.html,main.ts}`, `src/shared/{logger.ts,result.ts}`, `src/shared/time/clock.ts`, `src/shared/hooks/use-debounce.ts`, `src/shared/i18n/{en.ts,he.ts,use-t.ts,direction.ts}`, `tests/setup/vitest.setup.ts`, `tests/msw/server.ts`, `tests/e2e/fixtures.ts`, `tests/e2e/dashboard-smoke.spec.ts`.
- **בדיקות קודם:**
  - `logger.test.ts`: אין פלט מחוץ ל-DEV; ring buffer של 200 רשומות.
  - `result.test.ts`, `clock.test.ts`, `use-debounce.test.tsx`.
  - `i18n.test.ts`: מפתחות זהים ב-`en.ts` וב-`he.ts` נאכפים בטיפוס; `direction('he') === 'rtl'`.
  - בדיקת "קנרית" ל-ESLint: קובץ זמני עם `console.log` ו-`arr.push()` נכשל ב-lint, ואז נמחק.

*(סוף הקטע המשוחזר; מכאן הנוסח המקורי של סוכן התכנון.)*

  - E2E `dashboard-smoke.spec.ts` (הלוח נפתח עם `dir` נכון).
  - `theme.test.ts`: בהירה, כהה ולפי המערכת (`matchMedia` מדומה), ושינוי בזמן ריצה; יחס ניגודיות של לפחות 4.5:1 לכל זוג טקסט-רקע בשתי הערכות.
  - בדיקת build: הפונטים ורישיונות ה-OFL בחבילה, ואין הפניה לשרת פונטים חיצוני.
  - lint: מחרוזת קשיחה ב-JSX נכשלת (`react/jsx-no-literals`).
- **קבלה:**
  - `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage` ו-`pnpm build:all` עוברים מקומית וב-CI.
  - התוסף הבנוי נטען ידנית ב-Chrome, ב-Edge וב-Firefox.
  - `console.log` או `push` מכשילים את ה-lint, ו-commit על `main` נחסם.
  - מסך הדמו מוצג בסגנון "קטלוג" בערכה בהירה וכהה, בעברית ובאנגלית, עם הפונטים מהחבילה ובלי בקשת רשת לפונט.
- **כללי הנדסה בשלב:** ER-7 במלואו. ענף `chore/p1-scaffold`. commits מסוג `chore:`, `test:` ו-`ci:`. DoD 5.0.

### Phase 2 — Auth, GitHub client, סנכרון הקורפוס, לוח בקרה (High · 27–36 שעות)

- **מטרה:** MVP לקריאה בלבד: כל הכוכבים וכל הריפוזיטוריז בבעלות ברשימה אחת, עם חיפוש, פילטרים ומיון.
- **תלויות:** P1. spikes: S4 (G4), S5 (G5), S6 (G6). הנחות A1, A3, A8, A19–A22, A28, A30.
- **צעדים:**
  1. Dexie v1.
  2. auth: אחסון טוקן מוסתר, ו-`verify-token` (login, גישה לפרטיים, הרשאת כתיבת כוכבים). אשף onboarding עם טבלת ההרשאות מ-3.9 והצהרת הכנות מ-3.10.
  3. github-api: `http-client` עם base URL שאפשר להחליף (`WXT_GITHUB_API_BASE`, בשביל E2E [הנחה — לאימות: A3]), כותרות, Link, rate limit, סוגי שגיאה ו-Zod.
  4. corpus לפי 3.5: merge בפונקציה טהורה, סנכרון מלא ואינקרמנטלי עם checkpoints, reconcile, נעילה ו-scheduler.
  5. search: `repo-view`, filters, sort, search, ומצב השאילתה ב-URL hash.
  6. dashboard-ui: רשת וירטואלית של כרטיסי אינדקס בגובה קבוע, ומצב רשימה צפופה (D52); שם ב-`<bdi>` ותיאור ב-`dir="auto"`; סרגל פילטרים; מיון; סטטוס סנכרון; ותקציב ה-rate limit (`GET /rate_limit` ← `resources.core` [GNF Q3]).
  7. settings (כולל ערכת נושא, D51, ומצב תצוגה, D52) ו-`PrivacyStatement`.
  8. background: router ו-alarms.
  9. שרת mock ל-E2E.
- **קבצים:** `src/shared/db/*`, `src/shared/messaging/*`, `src/features/{auth,github-api,corpus,search,dashboard-ui,settings}/*`, `tests/fixtures/github-api/*.json` (סינתטיים), `tests/msw/handlers/github-rest.ts`, `tests/e2e/{mock-github-server.ts,onboarding-sync.spec.ts}`.
- **בדיקות קודם:**
  - `link-header.test.ts`: `next`, `last`, והיעדר כותרת.
  - `schemas.test.ts`: מפתחות לא מוכרים מושמטים [הנחה — לאימות: A30]; היעדר `has_downloads` תקין [GNF Q3]; payload פגום נדחה.
  - `http-client.test.ts` (msw):
    - הכותרות `Authorization`, `X-GitHub-Api-Version` ו-`Accept` נשלחות.
    - 401 → `GitHubAuthError`.
    - 403 או 429 עם `x-ratelimit-remaining: 0` → `GitHubRateLimitError` עם `resetAt`.
    - secondary → backoff.
    - 304.
    - שגיאת רשת.
  - `user-repos-api.test.ts`: אין `type` יחד עם `affiliation` או `visibility` (רגרסיה ל-422 [GNF Q6]).
  - `merge-repos.test.ts`: dedupe לפי `id`, שינוי שם, `sources`, וקלטים מוקפאים לא משתנים (ER-3).
  - `corpus-sync.test.ts` (fake-indexeddb + msw):
    - 5,000 כוכבים = 50 בקשות רשימה.
    - המשך מ-`nextUrl` אחרי קטיעה מדומה.
    - הסנכרון האינקרמנטלי נעצר ב-high-water mark.
    - ETag לפי G6.
  - `reconcile.test.ts`:
    - הסרות נרשמות רק אחרי ריצה שלמה.
    - עד 20 הסרות חשודות מאומתות.
    - ריפו `gone` בלי נתונים נמחק אחרי 30 יום.
  - `sync-lock.test.ts` ו-`sync-scheduler.test.ts` (fake browser, `ensureAlarms`).
  - `protocol.test.ts`: הודעה לא תקינה ושולח זר נדחים.
  - `filters`, `sort`, `search`, `query-state`: כולל טקסט בעברית, ותקציב ביצועים ל-10,000 רשומות.
  - רכיבים: `RepoGrid.test.tsx` (וירטואליזציה בכרטיסים וברשימה הצפופה), `FilterBar.test.tsx` (ה-hash מתעדכן), RTL ו-LTR.
  - E2E: `onboarding-sync.spec.ts`.
  - E2E: `grid-scroll.spec.ts` (גלילה של 10,000 רשומות בשני המצבים).
- **קבלה:**
  - רשימה אחת מציגה כוכבים, ריפוזיטוריז בבעלות (הפרטיים בכפוף ל-G4) ו-forks, בכרטיס אחד לכל ריפו (או בשורה אחת במצב הצפוף).
  - כל הפילטרים והמיונים של FR-09 שלא תלויים בתגים, בתיקיות, בתאריכים, במקור השמור (FR-19) או בבעלים (FR-20) – עובדים.
  - סנכרון מדומה של 5,000 פריטים = 50 בקשות רשימה, כמו בדוח [דוח §1].
  - הריגת ה-SW באמצע סנכרון ממשיכה מנקודת הביקורת.
  - 401 עוצר את הסנכרון בלי לגעת בנתונים.
  - המעבר בין כרטיסים לרשימה צפופה נשמר, והגלילה חלקה בשני המצבים ב-10,000 רשומות (NFR-04).
  - ערכת הנושא (בהירה, כהה או לפי המערכת) חלה מיד על הלוח ועל דף ה-options.
- **כללי הנדסה בשלב:** ענף `feat/p2-corpus-sync`. גבולות Zod: תשובות REST, `storage.local` (טוקן, הגדרות, התקדמות) והודעות. code-reviewer ו-security-reviewer. DoD 5.0.

### Phase 3 — תגים, הערות, ייצוא/ייבוא JSON (Medium–High · 24–32 שעות) – MVP אישי

- **מטרה:** הנתונים הראשונים שהמשתמש יוצר, עם רשת ביטחון כבר מהיום הראשון. מ-FR-17 גם קישורים מהריפו לחומרים שמחוץ ל-GitHub. מ-FR-19 גם מקור שלישי לקורפוס, "שמורים בתוסף".
- **תלויות:** P2. אין spikes; הרענון של השמורים משתמש בהכרעת G6 (`node_id`).
- **צעדים:**
  1. Dexie v2: `tags`, `repoTags`, `notes`, `backups`.
  2. `SyncMeta`: `deviceId`, `updatedAt` מונוטוני ו-tombstones.
  3. normalize לתגים, ו-stores.
  4. הרחבת החיפוש והפילטרים.
  5. רכיבי UI: `TagPicker` (יצירה תוך כדי הקלדה, מהמקלדת), `TagManager`, ו-`NoteEditor` (`dir="auto"`, שמירה אוטומטית אחרי 800ms).
  6. ייצוא וייבוא:
     - `ExportFile` v1 מלא, כולל מערכים ריקים לתיקיות ולתאריכי מעקב (בצעד 8 הוא עולה ל-v2 עם `links`).
     - ייצוא.
     - ייבוא: Zod, תצוגה מקדימה, גיבוי אוטומטי, merge או replace, ו-undo של הייבוא.
  7. באנר "לא בוצע ייצוא 14 יום".
  8. קישורים (FR-17): `link-schema` ו-`link-kind`, הטבלה `links` ב-Dexie v2, `link-store`, `LinksSection` בפאנל הפרטים, chip עם מספר בכרטיס ובשורה, חיפוש בכותרות וב-hosts, ו-`ExportFile` v2 עם `links` ומיגרציה בייבוא מ-v1.
  9. שמורים בתוסף (FR-19): `SavedRepo` והטבלאות `savedRepos` ו-`importBatches` ב-Dexie v2, reconcile שלא מסמן ריפו שמור כ-`gone`, `graphql-client` ורענון ב-batches של 100, פילטר "שמורים בתוסף", סימן סימנייה, "סימון בכוכב ב-GitHub" בפאנל הפרטים, שמירה לפי `owner/name` או URL, ו-`savedRepos` ב-`ExportFile` v2. ב-P3 ולא ב-P2, כי מצב השמירה הוא נתון משתמש עם `SyncMeta`, שמגיע ב-P3, והוא נכנס לאותו `ExportFile` v2.
- **קבצים:** `src/shared/sync-meta/*`, `src/features/{tags,notes,export-import}/*`, `src/features/links/*` ו-`src/features/saved/*` (בלי קובצי P7), `src/features/github-api/graphql-client.ts`.
- **בדיקות קודם:**
  - normalize: NFC, רווחים, lowercase ועברית.
  - `tag-store`: ייחודיות; שינוי שם להתנגשות מחזיר הצעת מיזוג; החייאת tombstone.
  - `repo-tag-store`: אידמפוטנטיות. בנוסף, הסרת תג נשמרת אחרי טעינה מחדש – רגרסיה ל-BGSM #76 "Save doesn't work for removed tags" [BE ראיות].
  - `note-store`.
  - חיפוש בהערות בעברית.
  - ייצוא: בלי טוקן ובלי הגדרות, ובסדר דטרמיניסטי.
  - ייבוא:
    - round-trip מחזיר שוויון עמוק.
    - קובץ פגום, גדול מדי או מגרסה עתידית לא משנה כלום.
    - undo של ייבוא משחזר את הגיבוי.
  - תיוג מהמקלדת בלבד.
  - `link-schema`: schemes אסורים נדחים, נרמול וגבולות אורך.
  - `link-kind`: טבלת ה-hostnames, בלי אף בקשת רשת.
  - `link-store`: תקרה, כפילות, tombstone והזזה שכותבת רשומה אחת.
  - ייבוא של קובץ v1 מצליח, בלי קישורים.
  - `saved-store`: שמירה אידמפוטנטית; ריפו שמור לא מסומן `gone` ב-reconcile; כוכב מעביר את ה-`SavedRepo` ל-tombstone.
  - `saved-refresh` (msw): עד 100 לבקשה; רק `null` מסמן `gone`; שגיאה כללית לא משנה כלום.
  - E2E.
- **קבלה:**
  - אוצר תגים אחד משמש גם את הכוכבים וגם את הריפוזיטוריז בבעלות.
  - הערות ניתנות לחיפוש.
  - ייצוא ואחריו ייבוא ל-DB ריק לא מאבדים מידע.
  - ייבוא שגוי מציג שגיאה ולא משנה נתונים.
  - קישור שנוסף לריפו מופיע בפאנל הפרטים ובכרטיס (או בשורה), ונמצא בחיפוש לפי כותרת או host.
  - URL עם scheme שאינו `http:` או `https:` לא נשמר באף מסלול.
  - ייצוא ואחריו ייבוא לא מאבדים קישורים, וקובץ v1 מיובא בלי קישורים.
  - ריפו שנשמר בתוסף מופיע בפילטר "שמורים בתוסף" עם סימן סימנייה, ואפשר לסמן אותו בכוכב מהפאנל.
  - אפשר לעבוד עם התוסף ביומיום.
- **כללי הנדסה בשלב:** ענף `feat/p3-tags-notes-export`. גבולות Zod: קובץ ייבוא, הודעות, `storage.local` וקלט קישור מה-UI. DoD 5.0.

### Phase 4 — תיקיות + תור "לא מסווג" (Medium · 19–27 שעות)

- **מטרה:** קיבוץ בלי תקרה, ותור טריאז' לכל המקורות. מ-FR-18 גם תת-תיקיות, ומ-FR-17 קישורים לתיקייה. מ-FR-20 גם קבוצות אוטומטיות לפי בעלים.
- **תלויות:** P3. S1 (G1, קריאה) – רק לייבוא Lists.
- **צעדים:**
  1. Dexie v3: `folders`, `folderItems`, `listsSnapshot`.
  2. stores ו-`unsorted.ts`.
  3. פילטרים `folder` ו-`unsorted`.
  4. `FolderSidebar` ו-`FolderView` (`#/folders/:id`), כולל חיפוש בתוך תיקייה.
  5. `UnsortedQueue` עם מקשים: `t` תג, `f` תיקייה, `j`/`k` ניווט, `s` דילוג לסשן, `o` פתיחה ב-GitHub.
  6. תיקיות בייצוא ובייבוא.
  7. [תלוי G1] ייבוא חד-פעמי של Lists קיימות כתיקיות ברמה העליונה (קריאה בלבד), ופילטר "לא באף רשימה" (36 הצבעות [דוח §5]).
  8. קישורי תיקייה (FR-17): `LinksSection` בכותרת של `FolderView`. מחיקת תיקייה מעבירה ל-tombstone את הקישורים שלה.
  9. עץ תיקיות (FR-18): `parentId` ו-`position`, ולידציה (בלי מעגלים, עומק עד 4, שם ייחודי בין תיקיות אחיות), `repairTree`, עץ בסרגל הצד עם קיפול ופתיחה מהמקלדת, פירורי לחם ו"תת-תיקייה חדשה" בכותרת, העברה, שינוי שם ומחיקה (תת-התיקיות עולות רמה), סינון ומונים שכוללים צאצאים, ובורר תיקיות כעץ בפאנל הפרטים ובתור הטריאז'.
  10. קבוצות לפי בעלים (FR-20): `owner-groups` ו-`OwnersSection` בסרגל הצד, ופילטר `owner`. ב-P4, כי סרגל הצד נבנה כאן.
- **קבצים:** `src/features/folders/*`, `src/features/owners/{owner-groups.ts,OwnersSection.tsx}`, `src/features/github-api/graphql-client.ts` (נוצר ב-P3; כאן מורחב ל-Lists), `src/features/github-lists/{lists-graphql.ts,lists-read.ts,membership-index.ts,import-lists.ts}`.
- **בדיקות קודם:**
  - stores.
  - `unsorted.test.ts`: מכסה את כל המקורות, כולל שמורים בתוסף (FR-19), ו-`gone` לא נכלל.
  - טריאז' מהמקלדת.
  - round-trip עם תיקיות.
  - `lists-read.test.ts`: דפדוף ברשימה עם יותר מ-100 פריטים, ואינדקס `Map<nodeId, Set<listId>>` [GNF Q2].
  - `import-lists.test.ts`: אידמפוטנטי, ולא כותב ל-GitHub.
  - קישורי תיקייה: אותה ולידציה ותקרה כמו בריפו, ומחיקת תיקייה.
  - `folder-tree.test.ts`: מעגל, רמה 5 ושם כפול בין תיקיות אחיות נדחים; `repairTree` דטרמיניסטי; צאצאים ומונים ייחודיים.
  - עץ בסרגל הצד מהמקלדת, כולל חצים הפוכים ב-RTL.
  - `owner-groups`: מונים משלושת המקורות, בלי `gone`; סדר ושוויון; 8 הראשונים ו"עוד".
  - E2E: `folder-tree.spec.ts`.
- **קבלה:**
  - ריפו יכול להשתייך לכמה תיקיות.
  - המונה של "לא מסווג" נכון בכל המקורות.
  - טריאז' של 10 ריפוזיטוריז מהמקלדת בלבד.
  - ייבוא Lists לא שולח אף מוטציה.
  - לתיקייה אפשר לצרף קישורים, והם נשמרים בייצוא ובייבוא.
  - אפשר ליצור תת-תיקייה עד רמה 4, להעביר, לשנות שם ולמחוק בלי לאבד ריפוזיטוריז, ובחירה של תיקיית אב מציגה גם את הצאצאים שלה.
  - בחירת בעלים בחלק "ארגונים" מסננת את הרשימה, והמונים נכונים בכל המקורות.
- **כללי הנדסה בשלב:** ענף `feat/p4-folders-unsorted`. גבולות Zod: תשובות GraphQL. DoD 5.0.

### Phase 5 — תאריכי מעקב ותזכורות (Medium · 14–18 שעות)

- **מטרה:** הבידול של התוסף – תאריך מעקב על הריפו עצמו, ותזכורת שלא הולכת לאיבוד [דוח §6].
- **תלויות:** P2 (alarms), P4 (מקש `d` בתור). הנחות A1, A17, A26, A29, A32.
- **צעדים:**
  1. Dexie v4: `followUps`, עם אינדקס על `nextFireAt`.
  2. `due-calc`: קבוצות (overdue, today, week, later) ובחירות מהירות (מחר ב-09:00, עוד 3 ימים, עוד שבוע, עוד חודש, תאריך חופשי).
  3. store ו-snooze.
  4. `reminder-scheduler` לפי 3.6.
  5. `notifier` ו-`badge`, ובקשת ההרשאה האופציונלית `notifications`.
  6. `FollowUpPicker` ו-`DueView` (`#/due`), מיון לפי תאריך מעקב, פילטר overdue, ומקש `d` בתור.
  7. תאריכי מעקב בייצוא ובייבוא.
- **קבצים:** `src/features/follow-ups/*`.
- **בדיקות קודם:**
  - `due-calc`: גבולות, ומעברי שעון קיץ ב-`Asia/Jerusalem` וב-`America/New_York`, עם `clock` מוזרק.
  - snooze.
  - scheduler עם fake alarms: `ensureAlarms`, ו-catch-up אחרי "כיבוי".
  - notifier:
    - בלי הרשאה – badge בלבד.
    - התראה אחת לכל `nextFireAt`.
    - יותר מ-3 פריטים – התראת סיכום אחת.
  - `DueView`.
  - round-trip.
  - E2E: `due-reminders.spec.ts`.
- **קבלה:**
  - פריט שזמנו עבר מייצר בדיוק התראה אחת (או badge) – תוך 15 דקות מהמועד, או מיד בהפעלה הבאה אם המועד הוחמץ.
  - snooze מזיז את הפריט, ו-done מסיר אותו.
  - [ידני] הכול עובד גם אחרי הפעלה מחדש של הדפדפן.
- **כללי הנדסה בשלב:** ענף `feat/p5-follow-ups`. DoD 5.0.

### Phase 6 — פעולות bulk עם undo, והצעות תיוג (High · 17–23 שעות)

- **מטרה:** עבודה בכמות בלי פחד: preview לפני כל פעולה, ו-undo אחריה.
- **תלויות:** P3–P5. unstar דורש Starring write, שהיא הרשאה מתועדת [דוח §1], [GNF Q3]. G2 (אזהרת unstar). הנחה A9.
- **צעדים:**
  1. Dexie v5: `undoLog`.
  2. `selection`: toggle, טווח עם shift, ובחירת כל מה שעבר את הסינון.
  3. `bulk-plan`: פונקציה טהורה שמחזירה תוכנית שינויים, no-ops ואזהרות.
  4. `bulk-apply`: טרנזקציה אחת, ושמירת הפעולה ההפוכה.
  5. `undo-log`: 20 פעולות או 7 ימים. הוא גם מדווח על מה שכבר לא אפשר לבטל בגלל עריכות מאוחרות יותר.
  6. מחיקה ומיזוג של תגים עוברים דרך ה-undo.
  7. `unstar-runner`:
     - בדיקת הרשאה.
     - `DELETE` סדרתי, בקצב של 1 לשנייה.
     - דיווח על כשל חלקי.
     - undo = `PUT` עם `Content-Length: 0` [GNF Q3], ואזהרה שתאריך הכוכב יתאפס [הנחה — לאימות: A9].
  8. `BulkBar` ו-`BulkPreviewDialog`.
  9. auto-tag:
     - `topic-frequency` ו-`suggest-tags`: סף של לפחות 5, עד 30 הצעות, ומיפוי לתגים קיימים.
     - `AutoTagReview`: עריכה ומיזוג לפני ההחלה. ההחלה עוברת דרך bulk-plan, preview ו-undo.
  10. unstar עם "להשאיר כשמור בתוסף" (FR-19, D49): בחירה ב-preview, `SavedRepo` אחרי `DELETE` מוצלח, ו-undo שמבטל את שניהם. מ-P7 ה-`unstar-runner` עובר ל-bucket המשותף (3.8).
- **קבצים:** `src/features/{bulk,auto-tag}/*`.
- **בדיקות קודם:**
  - `selection`: בלי מוטציות.
  - `bulk-plan`: כל סוגי הפעולה, ו-no-op.
  - apply ואחריו undo מחזירים מצב זהה.
  - `unstar-runner` עם msw ו-fake timers: throttle, כשל חלקי, ו-403 בלי הרשאה.
  - `suggest-tags` עם fixture של 800 topics שונים מחזיר עד 30 הצעות – רגרסיה ל-BGSM #9 [BE ראיות].
  - unstar עם "להשאיר": הריפו עובר ל"שמורים בתוסף" ולא ל-`gone`; undo מחזיר מצב זהה.
  - E2E: `bulk-undo.spec.ts`.
- **קבלה:**
  - אין apply בלי preview.
  - undo של פעולה מקומית מחזיר מצב זהה.
  - auto-tag לא יוצר תג בלי אישור ולא חורג מהתקרה.
  - unstar דורש אישור שמציג את מספר הריפוזיטוריז, ומדווח על כשלים.
  - unstar מציע "להשאיר כשמור בתוסף" (ברירת המחדל) או "הסרה".
- **כללי הנדסה בשלב:** ענף `feat/p6-bulk-undo-autotag`. DoD 5.0.

### Phase 7 — הזרקות ל-github.com (High · 26–38 שעות)

- **מטרה:** נראות במקום שבו המשתמש כבר מסמן בכוכב ("having a secondary service is a faff" [דוח §5]), בלי שתלות ב-DOM תשבור פונקציונליות [דוח §6]. מ-FR-17 גם שמירה מהירה של הלשונית הפתוחה כקישור. מ-FR-19 גם הוספת ריפוזיטוריז מדפי ארגון ומשתמש, בכוכב או בשמירה בתוסף.
- **תלויות:** P2–P6. הרשאה חדשה: content script על `https://github.com/*`, ומ-FR-17 גם `activeTab` ו-`contextMenus`. הנחות A15, A18, A36–A42. Starring write אופציונלית: בלעדיה הייבוא שומר בלבד.
- **צעדים:**
  1. content script יחיד, עם router (`page-detect`).
  2. כל ה-selectors בקובץ אחד. העוגנים הם `href` של הריפו, לא classes.
  3. `nav-observer` לניווט SPA. הסימפטום שזה פותר הוא Remu #34: "צריך רענון ידני אחרי הוספת תגים" [BE KQ5].
  4. handlers ב-background, עם בדיקת sender.
  5. `annotations-client`: batch ו-cache.
  6. UI ב-Shadow root:
     - badges בשני הטאבים: תגים, תחילת ההערה, due ותאריך הכוכב.
     - פאנל עריכה בדף הריפו.
  7. מתגים: גלובלי, לכל משטח, ו"הסתר" בכל עמוד (כמו "hide table" של BGSM [דוח §6]).
  8. אבחון: עוגן חסר → העמוד לא משתנה, ונרשמת רשומה ב-Diagnostics.
  9. fixtures מנוקים, ו-workflow שבועי לזיהוי DOM drift.
  10. קישורים בהזרקות (FR-17): `linkCount` בתשובה של `annotations/byFullNames` ו-chip בשני הטאבים. ב-`RepoPagePanel` – רשימת הקישורים של הריפו, עם הוספה, עריכת כותרת והסרה, דרך `links/*` ורק לריפו שבדף.
  11. popup (D12): `capture/activeTab` ב-background, ו-`CaptureForm` משותף ל-popup ולנתיב `dashboard.html#/capture`. בורר התיקיות מוצג כעץ (FR-18).
  12. תפריט הקשר (D40): "שמירה כקישור לריפו…" על דפים ועל קישורים → `capture.pending` → `dashboard.html#/capture`.
  13. דפי בעלים (FR-19): זיהוי `github.com/<owner>`, `?tab=repositories` ו-`/orgs/<org>/repositories` (לא בפרופיל של המשתמש עצמו), כפתור ב-`InjectToolbar` שפותח את `OwnerPicker` בלי תלות בעוגן DOM, ורשימה מה-API דרך `owner/listRepos`.
  14. ייבוא (FR-19): preview, `ImportBatch`, כתיבות כוכב דרך `write-throttle` (ה-bucket המשותף; גם ה-unstar של P6 עובר אליו) עם התקדמות ו-`import:resume`, ו-undo.
  15. ריפו שמור בפאנל של דף הריפו, וכפתור "שמירה בתוסף" בדף של ריפו שלא בקורפוס (`saved/*`).
  16. וריאנט "שקט" (D53): קווים דקים, תגים קטנים וסימן ריבועי קטן; מצב הצבע לפי ה-attributes של GitHub על `<html>` (`github-color-mode`), הגופן של GitHub, ו-`lang` ו-`dir` לפי שפת התוסף על ה-Shadow root.
  17. בדיקת LTR בכל המשטחים (FR-16): E2E שמחליף שפה ובודק כל משטח.
- **קבצים:** `src/entrypoints/github.content/index.ts`, `src/features/inject/*`, `src/features/settings/Diagnostics.tsx`, `tests/fixtures/github-dom/{stars-tab,repos-tab,repo-page}.html`, `.github/workflows/dom-drift.yml`, `tests/e2e/injections.spec.ts`, `src/entrypoints/popup/*`, `src/features/links/{link-handlers,capture,context-menu}.ts`, `src/features/links/CaptureForm.tsx`, `tests/e2e/link-capture.spec.ts`, `src/features/owners/*` (קובצי P7), `src/features/saved/saved-handlers.ts`, `src/features/github-api/{owner-repos-api,write-throttle}.ts`, `src/features/inject/RepoPageSaved.tsx`, `tests/e2e/owner-import.spec.ts`, `src/features/inject/github-color-mode.ts`, `tests/fixtures/github-dom/color-mode-*.html`, `tests/e2e/ltr-rtl.spec.ts`.
- **בדיקות קודם:**
  - `page-detect`: וריאציות של query string, ונתיבים שמורים (`/settings`, `/orgs/...` חוץ מ-`/orgs/<org>/repositories`, `/stars/...`); דפי בעלים (FR-19), בלי הפרופיל של המשתמש עצמו.
  - selectors מול fixtures: עוגן חסר מחזיר `null` בלי חריגה.
  - `nav-observer`: render אחד לכל מעבר.
  - הודעה מ-sender זר נדחית.
  - mount אידמפוטנטי: אין badges כפולים.
  - batching.
  - E2E עם `context.route('https://github.com/**')` שמגיש את ה-fixtures.
  - `link-handlers`: קישורים רק לריפו שבדף; sender זר נדחה; URL אסור נדחה גם כשה-UI נעקף.
  - `capture`: בלי הענקה, או עם scheme אסור – שגיאה; `capture.pending` קודם ללשונית הפעילה, ונמחק בקריאה.
  - `context-menu`: רישום אידמפוטנטי; `linkUrl` מול `pageUrl`.
  - E2E: `link-capture.spec.ts`.
  - `owner-repos-api` (msw): ארגון מול משתמש לפי `type`; דפדוף; Zod.
  - `import-runner`: bucket משותף, המשך אחרי הריגה, 403 משני → המתנה; undo.
  - E2E: `owner-import.spec.ts`.
  - `github-color-mode`: בהיר, כהה, auto, שינוי בזמן ריצה ו-fallback.
  - E2E: `ltr-rtl.spec.ts`.
- **קבלה:**
  - badges מופיעים בטאב הכוכבים ובטאב הריפוזיטוריז של המשתמש עצמו, ובדפי ריפו שבקורפוס.
  - "הסתר" מסיר את כל ה-UI המוזרק מיד.
  - עוגן חסר לא משנה את העמוד ומדווח באבחון.
  - ניווט SPA מתעדכן בלי רענון.
  - מספר הקישורים מופיע בשורות של שני הטאבים, ורשימת הקישורים עם הוספה מופיעה בדף הריפו.
  - הלשונית הפתוחה נשמרת כקישור מה-popup ומתפריט ההקשר, בלי הרשאת `tabs` ובלי host permissions חדשות.
  - בדף ארגון אפשר לבחור ריפוזיטוריז, לשמור או לסמן בכוכב לכל שורה, ולבטל את הייבוא כולו.
  - ריפו שמור לא מופיע בטאב הכוכבים, ומופיע בפאנל של דף הריפו.
  - ה-UI המוזרק "שקט", מסומן בריבוע קטן, ועוקב אחרי מצב הצבע של GitHub בלי קשר להגדרת הערכה של התוסף.
  - כל משטח עובד באנגלית (LTR) ובעברית (RTL).
- **כללי הנדסה בשלב:** ענף `feat/p7-github-injections`. Zod על כל הודעה מה-content script ומה-popup, ועל כל תשובת API לרשימת הבעלים. `react/no-danger`. security-reviewer. DoD 5.0.
- **חלוקה לשני חצאים (2026-11-03):** חצי הלוגיקה (ענף `wip/p7a`) בנה את `page-detect`, `selectors` (על לכידות אנונימיות), `nav-observer`, `annotations-client`, `inject-settings`, `github-color-mode`, את ה-content script עם router שלא מרכיב UI, את ה-handlers ב-background (`annotations/*`, `tags/*`, `folders/list`, `dashboard/open`, `inject/*`, `links/*`, `saved/*`, `capture/activeTab`, `owner/listRepos`), את תפריט ההקשר ואת `owner-repos-api`, וההרשאות `activeTab` ו-`contextMenus` נוספו ל-manifest. חצי ה-UI ממשיך מכאן: `mount.ts` ורכיבי ה-Shadow root (`StarsTabBadges`, `ReposTabBadges`, `RepoPagePanel`, `RepoPageLinks`, `RepoPageSaved`, `InjectToolbar`, `OwnerPicker`, `ImportPreview`) בווריאנט השקט, ה-popup עם `CaptureForm` (והסרת `action.onClicked`), `Diagnostics.tsx`, ה-workflow של DOM drift וכל בדיקות ה-E2E של השלב (T7.11, T7.19, T7.25, T7.28). T7.23 (ה-throttle המשותף, הייבוא, ה-runner וה-undo) נבנה אחר כך באותו ענף; `ImportPreview` עובר לחצי ה-UI יחד עם `OwnerPicker`, והודעות הייבוא מתקבלות רק מדפי התוסף (M3), ולכן האישור הסופי הוא נתיב בלוח. ה-UI המוזרק לא יקבל `web_accessible_resources` (בדיקת ה-build נכשלת אם יופיעו), ולכן הסגנונות נכנסים ל-Shadow root כטקסט ולא כקובץ CSS של WXT במצב `ui`.

### Phase 8 — Gist sync (High · 20–28 שעות)

- **מטרה:** סנכרון בין מכשירים בלי שרת ובלי לאבד עריכות.
- **תלויות:** P3–P6 (ישויות עם `SyncMeta`). S7 (G7). הרשאה: Gists read/write. הנחות A11, A12.
- **צעדים (לפי 3.7):**
  1. `gist-api`.
  2. `gist-payload`: פיצול לפי G7, ו-`repoRefs` פרטיים בלי `fullName`.
  3. `merge` כפונקציה טהורה.
  4. `note-conflicts-store` (Dexie v6).
  5. `gist-sync`: pull, merge, push ואימות, עם עד 3 ניסיונות וגיבוי לפני כל מיזוג.
  6. `gist-scheduler` ו-`tombstone-gc`.
  7. מסך הגדרות ומסך קונפליקטים, עם אזהרת "סודי אינו פרטי".
  8. קישורים (FR-17) ב-payload וב-merge, כרשומות נפרדות עם tombstones.
  9. עץ תיקיות (FR-18): `repairTree` אחרי כל מיזוג – מעגלים, תיקיות יתומות וחריגת עומק – עם הודעה חד-פעמית ורשומת אבחון.
  10. שמורים בתוסף ו-batches של ייבוא (FR-19) ב-payload, עם כותב יחיד ל-batch (3.7).
- **קבצים:** `src/features/github-api/gist-api.ts`, `src/features/gist-sync/*`.
- **בדיקות קודם:**
  - property tests למיזוג: `merge(a,b) == merge(b,a)` ו-`merge(a,a) == a`.
  - tombstone מול עדכון.
  - תגים כפולים.
  - עותק קונפליקט להערות.
  - מונוטוניות של החותמות תחת סטיית שעון.
  - `gist-sync` עם msw: מרוץ → ניסיון חוזר; `truncated`; 404 → השבתה מסודרת.
  - schema שמוודא שאין טוקן, הגדרות או metadata של GitHub.
  - אינטגרציה: שני DB-ים מול שרת Gist מדומה.
  - קישורים: הוספות מקבילות לאותו ריפו משני מכשירים נשמרות שתיהן; URL כפול; סדר זהה בשני המכשירים.
  - עץ: העברות מקבילות שיוצרות מעגל או חריגת עומק, ומחיקה מקבילה שמשאירה תיקייה יתומה, מתכנסות לעץ תקין.
  - שמורים: שמירה במכשיר אחד מגיעה לשני; `fullName` של שמור פרטי לא נכנס ל-payload; batch רץ רק במכשיר המקור.
- **קבלה:**
  - שני מכשירים מתכנסים אחרי עריכות בשני הצדדים.
  - מחיקות מתפשטות.
  - עריכה מקבילה של הערה לא מאבדת טקסט.
  - ה-payload לא מכיל טוקן ולא שמות של ריפוזיטוריז פרטיים.
  - כשל סנכרון לא פוגע ב-DB המקומי.
  - הוספות מקבילות של קישורים בשני מכשירים לא הולכות לאיבוד.
  - העברות מקבילות של תיקיות לא משאירות מעגל, תיקייה יתומה או עומק מעל 4.
  - ריפו שנשמר בתוסף במכשיר אחד מופיע כשמור גם במכשיר השני.
- **כללי הנדסה בשלב:** ענף `feat/p8-gist-sync`. Zod על כל payload נכנס. security-reviewer. DoD 5.0.

### Phase 9 — כתיבה ל-GitHub Lists (High · 21–30 שעות)

- **מטרה:** לכתוב תיקיות נבחרות ל-GitHub Lists, שכבת ההישרדות, בלי לאבד חברויות קיימות.
- **תלויות:** P4 (תיקיות, `lists-read`). S1 (G1), S2 (G2), S3 (G3), S6 (G6). הנחות A10, A13, A27, A31.
- **צעדים (לפי 3.8):**
  1. [תלוי G1] `lists-token`.
  2. Dexie v7: `listsOutbox`, `listsRuns`.
  3. מוטציות, וטיפול ב-`errors` בגוף התשובה [הנחה — לאימות: A27].
  4. `budget` ו-`plan-writeback`.
  5. `throttle` מתמיד, מעל ה-bucket המשותף מ-P7 (`write-throttle`).
  6. `outbox-store` ו-`outbox-runner` (alarms, backoff).
  7. `verify`, snapshot לפני ריצה ושחזור ממנו.
  8. `ListsMappingPanel` (מונה X/32, ברירת מחדל `isPrivate: true`) ו-`WritebackPreview`.
  9. שיטוח (FR-18, D44): תיקייה ממופה נכתבת יחד עם כל הצאצאים שלה לרשימה אחת, ותת-תיקייה ממופה בנפרד רק בבחירה מפורשת. `ListsMappingPanel` מסביר שההיררכיה לא עוברת ל-GitHub.
  10. ריפו ששמור בתוסף (FR-19) מדולג, עם הערה ב-`WritebackPreview` והצעה לסמן אותו בכוכב.
- **קבצים:** `src/features/github-lists/{lists-token,budget,plan-writeback,throttle,outbox-store,outbox-runner,verify}.ts`, `ListsMappingPanel.tsx`, `WritebackPreview.tsx`.
- **בדיקות קודם:**
  - `plan-writeback` – בדיקת הרגרסיה המרכזית: החברות ברשימות לא מנוהלות נשמרת תמיד. בנוסף:
    - no-op כשאין הבדל.
    - חריגה מ-32 רשימות נחסמת.
    - שם ארוך מ-32 תווים, ושם כפול.
    - ריפוזיטוריז שלא בכוכב מוחרגים לפי G2.
    - ריפו פרטי לא נכתב לרשימה ציבורית.
    - drift מזוהה.
  - `throttle`: לא חורג מהקצב גם אחרי הפעלה מחדש מדומה.
  - `outbox-runner`: ממשיך אחרי הריגה; 403 משני → המתנה.
  - `verify`: אי-התאמה → עד 2 ניסיונות חוזרים → failed.
  - GraphQL שמחזיר HTTP 200 עם `errors`.
  - שיטוח: הסט הרצוי הוא הריפוזיטוריז הייחודיים בתת-העץ; ריפו פרטי בתת-תיקייה לא נכתב לרשימה ציבורית; drift של הסרה בתת-תיקייה מוצג ב-preview.
  - ריפו שמור בתיקייה ממופה לא נשלח לאף מוטציה.
  - E2E מול GraphQL מדומה.
- **קבלה:**
  - אף מוטציה לא נשלחת בלי אישור של ה-preview.
  - אחרי ריצה, החברות ברשימות המנוהלות זהה לתיקיות, באימות בקריאה חוזרת.
  - החברות ברשימות הלא-מנוהלות לא השתנתה.
  - הקצב לא חורג מה-throttle.
  - רשימה של תיקייה ממופה מכילה גם את הריפוזיטוריז של הצאצאים שלה.
  - ריפו ששמור בתוסף לא נכתב לרשימה, וה-preview מציג אותו עם הצעה לסמן בכוכב.
  - ריצה ממשיכה אחרי הפעלה מחדש.
  - [ידני] ניסוי אמיתי על תיקייה של עד 5 ריפוזיטוריז, ברשימה פרטית.
- **כללי הנדסה בשלב:** ענף `feat/p9-lists-writeback`. Zod על כל תשובת GraphQL. security-reviewer. DoD 5.0.

### Phase 10 — אריזה ל-Edge ו-Firefox ודפי חנות (Medium · 10–15 שעות)

- **בוטל:** המשתמש ביטל את השלב ב-2026-12-24. הסעיף נשאר כאן לתיעוד.
- **מטרה:** ארטיפקטים לשלוש החנויות ובדיקת smoke ידנית. הפרסום בחנויות אופציונלי, כי המטרה היא שימוש עצמי.
- **תלויות:** P1–P9, או כל תת-קבוצה שמוכנה. הנחות A16, A17, A25, A33, A38.
- **צעדים:**
  1. Firefox:
     - `browser_specific_settings.gecko` (`id` placeholder, `strict_min_version`).
     - הצהרת איסוף נתונים. ב-AMO מוצגות הצהרות כאלה, למשל אצל BGSM [BE ראיות], [הנחה — לאימות: A25].
     - `web-ext lint` נקי.
     - בדיקה והענקה של host permission בזמן ריצה [הנחה — לאימות: A16].
     - זיהוי תמיכה בכפתורי התראה [הנחה — לאימות: A17].
  2. Edge: build עם `-b edge`.
  3. נכסי חנות ב-`store/`: אייקונים בגדלים 16, 32, 48 ו-128, צילומי מסך ב-en וב-he, טקסטי listing והצדקה לכל הרשאה.
  4. `README.md` ו-`PRIVACY.md`. ייתכן שה-hook שחוסם קבצי `.md` ידרוש אישור.
  5. סקירת פרטיות לפני שה-repo הופך לציבורי.
  6. `wxt zip` ב-CI.
  7. בדיקת שחרור לפונטים (D54): ה-zip כולל את רישיונות ה-OFL ולא מפנה לשרת פונטים.
- **רשימת smoke ידנית** (לכל דפדפן):
  1. התקנה נקייה, onboarding, טוקן וסנכרון.
  2. חיפוש, פילטר ומיון; RTL ב-he ו-LTR ב-en; ערכה בהירה, כהה ולפי המערכת; כרטיסים ורשימה צפופה.
  3. תג, הערה, קישור (גם מה-popup ומתפריט ההקשר), תיקייה ותת-תיקייה, שמירה בתוסף בלי כוכב, תאריך, ייצוא וייבוא.
  4. תזכורת שזמנה עבר → התראה או badge, ו-snooze.
  5. bulk ו-undo.
  6. הזרקות בשלושת המשטחים, ייבוא מדף ארגון, והסתרה.
  7. Gist sync, אם הוא מופעל.
  8. preview של Lists.
  9. הפעלה מחדש של הדפדפן: ה-alarms חוזרים והסנכרון ממשיך.
  10. Firefox: הענקת host permission, ואין כפתורים בהתראות.
- **בדיקות קודם:** `host-permission-check.test.ts`, `notification-capabilities.test.ts`, ובדיקת ה-zip לפונטים (T10.12).
- **קבלה:**
  - ה-CI מפיק שלושה קובצי zip.
  - רשימת ה-smoke עוברת ב-Chrome, ב-Edge וב-Firefox.
  - חיפוש של ה-handle ומספרי החשבון ב-repo לא מחזיר כלום.
  - כל zip כולל את הפונטים ואת רישיונות ה-OFL, ואין בו הפניה לשרת פונטים.
- **כללי הנדסה בשלב:** ענף `chore/p10-release`. DoD 5.0.

### Phase 11 — later, אופציונלי (Medium · 12–20 שעות)

- ייצוא ICS: בלי הרשאות, כהורדת Blob [הנחה — לאימות: A35].
- ייצוא ל-Raindrop ול-Todoist דרך `optional_host_permissions` וטוקן של המשתמש. ל-API של Raindrop יש מגבלה של 120 בקשות לדקה [דוח §4], [הנחה — לאימות: A35].
- OAuth device flow [הנחה — לאימות: A35].
- side panel [הנחה — לאימות: A16].
- מידע upstream ל-forks (לפי G6).
- כל פריט נבנה ב-RED→GREEN, בענף וב-PR משלו.

---

## 6. תלויות

### 6.1 ספריות

הגרסה היא הגרסה היציבה העדכנית בזמן Phase 1, נעולה ב-`pnpm-lock.yaml`. Dependabot מעדכן פעם בשבוע.

| חבילה | סוג | למה | שלב |
|---|---|---|---|
| `react`, `react-dom` | runtime | UI ללוח ולהזרקות | P1 |
| `zod` | runtime | ולידציה בכל גבול (ER-4) | P1 |
| `dexie`, `dexie-react-hooks` | runtime | IndexedDB עם גרסאות, מיגרציות ו-`liveQuery` | P2 |
| `@tanstack/react-virtual` | runtime | רשת כרטיסים ורשימה צפופה וירטואליות ל-5,000–10,000 ריפוזיטוריז (D52) | P2 |
| קובצי woff2 מקומיים של Secular One, Heebo ו-Space Mono (למשל מחבילות `@fontsource/*`), עם רישיונות OFL | נכסים בחבילה | פונטים בלי שרת חיצוני (D54) | P1 |
| `date-fns` | runtime | חישובי תאריכים מקומיים ושעון קיץ | P2/P5 |
| `clsx`, `tailwind-merge`, `@radix-ui/*` (רק עם shadcn/ui) | runtime, אופציונלי | הרכבת classes ורכיבים נגישים | P1 |
| `wxt`, `@wxt-dev/module-react` | dev | build של MV3 לשלושה דפדפנים [דוח §6] | P1 |
| `typescript` | dev | strict | P1 |
| `tailwindcss` (+ plugin ל-Vite) | dev | utilities לוגיים ל-RTL | P1 |
| `eslint`, `typescript-eslint`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-functional`, `eslint-config-prettier` | dev | אכיפה של ER-2, ER-3 ו-ER-4 | P1 |
| `prettier` | dev | פורמט | P1 |
| `vitest`, `@vitest/coverage-v8`, `jsdom` | dev | unit ו-integration, וכיסוי | P1 |
| `fake-indexeddb` | dev | Dexie בבדיקות | P1 |
| `msw` | dev | mock של REST, GraphQL ו-Gists | P1 |
| `@testing-library/react`, `@testing-library/user-event` | dev | בדיקות רכיבים | P1 |
| `@playwright/test` | dev | E2E ב-Chromium | P1 |
| `web-ext` | dev | `web-ext lint` | P1 |
| `husky`, `lint-staged`, `@commitlint/cli`, `@commitlint/config-conventional` | dev | ER-6 | P1 |
| ב-CI: `actions/checkout`, `actions/setup-node`, `pnpm/action-setup`, `gitleaks/gitleaks-action` (נעולים לגרסה) | CI | build, בדיקות וסריקת סודות | P1 |

### 6.2 נקודות קצה של GitHub

| נקודת קצה | שימוש | הרשאה | שלב | מקור |
|---|---|---|---|---|
| `GET /user` | login (לזיהוי עמוד הפרופיל של המשתמש) ואימות הטוקן | [הנחה — לאימות: A22] | P2 | – |
| `GET /user/starred` עם `Accept: application/vnd.github.star+json`, `sort=created`, `direction=desc`, `per_page=100` | קורפוס הכוכבים, כולל `starred_at` | Starring: Read | P2 | [דוח §1], [GNF Q3] |
| `GET /user/starred/{owner}/{repo}` | אימות הסרות חשודות (204/404) | Starring: Read | P2 | [GNF Q3] |
| `DELETE` / `PUT /user/starred/{owner}/{repo}` (`Content-Length: 0`) | bulk unstar, ו-undo שלו; סימון בכוכב של ריפו שמור ומייבוא (FR-19) | Starring: Write | P3, P6, P7 | [GNF Q3] |
| `GET /user/repos?affiliation=owner&visibility=all&sort=pushed&direction=desc&per_page=100[&since=]` | קורפוס הריפוזיטוריז בבעלות | S4 | P2 | [GNF Q6] |
| `GET /rate_limit` (`resources.core`, `resources.graphql`) | תצוגת התקציב | – | P2 | [GNF Q3], [GNF Q10] |
| `POST /graphql`: `viewer { lists(first: 100) { nodes { id name slug description isPrivate lastAddedAt items(first: 100, after: $c) { pageInfo { hasNextPage endCursor } nodes { ... on Repository { id nameWithOwner } } } } } }` | קריאת Lists ובניית אינדקס החברות | S1 | P4/P9 | [GNF Q2] |
| המוטציות `createUserList`, `updateUserList`, `deleteUserList`, `updateUserListsForItem` | write-back | S1 | P9 | [דוח §1], [GNF Q2] |
| `rateLimit { cost remaining resetAt }` | ניטור עלות | – | P9 | [GNF Q10] |
| `POST /gists`, `GET /gists/{gist_id}`, `PATCH /gists/{gist_id}` | Gist sync | Gists: R/W (S7) | P8 | [הנחה — לאימות: A12]; ההרשאה: [דוח §2] |
| `GET /users/{owner}`, `GET /orgs/{org}/repos`, `GET /users/{user}/repos` (`per_page=100`) | סוג הבעלים, ורשימת הריפוזיטוריז הציבוריים ל-picker (FR-19) | [הנחה — לאימות: A40] | P7 | – |
| `POST /graphql`: `nodes(ids: [...]) { ... on Repository { ... } }`, עד 100 לבקשה | רענון ה-metadata של השמורים בתוסף (FR-19) | [הנחה — לאימות: A41] | P3 | – |
| **לא בשימוש:** `GET /users/{username}/starred` (בסיכון לאור הכיוון של GitHub ב-2026 [דוח §1]); REST ל-Lists (לא קיים [GNF Q2]); `PUT .../topics` (לא בתכולה) | – | – | – | – |

### 6.3 הרשאות

ראו סעיף 3.9: טבלת הרשאות ה-manifest וטבלת הרשאות הטוקן.

---

## 7. סיכונים

| # | סיכון | חומרה | מקור | מיטיגציה |
|---|---|---|---|---|
| R1 | שינויי DOM ב-GitHub שוברים את ההזרקות | MEDIUM (סבירות גבוהה, פגיעה בנוחות בלבד) | [דוח §6], [BE KQ5] (Remu ב-2020, ושוב עם Lists) | הלוח הוא המסך הראשי; selectors בקובץ אחד; עוגנים לפי `href`; כשל שקט עם אבחון; מתג הסתרה; fixtures ובדיקת DOM drift שבועית |
| R2 | eviction של service worker באמצע סנכרון או outbox | MEDIUM | NFR-05, [הנחה — לאימות: A1] | checkpoints; Web Locks עם TTL; `sync:resume`; ריצה בלוח כשהוא פתוח; upsert אידמפוטנטי |
| R3 | דליפת טוקן | HIGH | [דוח §5] (אמון, Astral) | fine-grained מינימלי עם תפוגה; הטוקן לא בייצוא, ב-Gist, בלוגים או ב-content scripts; תצוגה דרך React בלבד; gitleaks; הצהרת כנות בממשק |
| R4 | rate limits (ראשי ומשני) | LOW בקריאה, MEDIUM בכתיבה | [דוח §1] (כאחוז מהתקציב), [GNF Q10] | בקשות סדרתיות; קריאת `x-ratelimit-*`; backoff; throttle משותף ל-unstar, לכוכבים מייבוא ול-Lists |
| R5 | תקרת 32 רשימות ו-replace-all גורמים לאובדן חברות ברשימות | HIGH | [דוח §1], [GNF Q2] | union עם רשימות לא מנוהלות; קריאה טרייה לפני כתיבה; dry-run; snapshot ושחזור; אימות בקריאה חוזרת; מונה תקציב; בדיקת רגרסיה ייעודית |
| R6 | Lists API, שעדיין ב-"public preview", ישתנה | MEDIUM | [דוח §1] | מודול מבודד מאחורי מתג; Zod; כשל לא נוגע בנתונים המקומיים |
| R7 | קונפליקטים ב-Gist sync | MEDIUM | [דוח ט7], [BE KQ5] (Remu #63, #16) | LWW לכל רשומה, tombstones, עותקי קונפליקט, גיבוי לפני מיזוג וניסיון חוזר אופטימי |
| R8 | פינוי של IndexedDB, מחיקה בהסרת התוסף או בניקוי נתוני גלישה | HIGH | [דוח §2] (Noisepoint: "uninstall may delete notes"), [BE KQ5] (Ivans-11: "Clearing browser data erases them") | `unlimitedStorage` ו-`navigator.storage.persist()` [הנחה — לאימות: A14]; הצגת סטטוס ה-persist; תזכורת ייצוא כל 14 יום; Gist; Lists |
| R9 | דחייה במדיניות החנויות | MEDIUM | [דוח §2] (ניקוי ה-MV2) | MV3 בלבד; הרשאות מינימליות עם הצדקה; privacy policy; בלי קוד מרוחק; הצהרות איסוף נתונים [הנחה — לאימות: A25] |
| R10 | הבדלים ב-Firefox | MEDIUM | [BE KQ7] | WXT; זיהוי יכולות; בדיקת host permission [הנחה — לאימות: A16]; smoke ידני |
| R11 | auto-tag מייצר רעש | MEDIUM | [BE ראיות] (BGSM #9) | סף, תקרה, אישור ו-undo; בדיקת רגרסיה עם 800 topics |
| R12 | Gist סודי אינו פרטי | MEDIUM | [הנחה — לאימות: A11] | אזהרה בממשק; בלי שמות של ריפוזיטוריז פרטיים ב-payload; הצפנה later |
| R13 | unstar בטעות (פעולה בצד GitHub) | MEDIUM | [הנחה — לאימות: A9] | preview עם ספירה; אישור; throttle; undo = סימון מחדש, עם אזהרה שתאריך הכוכב יתאפס |
| R14 | שחיקה של מתחזק יחיד, או scope creep | MEDIUM | [דוח §3] (פרויקטי סוף-שבוע שנעצרים תוך שנה) | MVP אישי ב-P3; שלבים עצמאיים; Dependabot; קוד פתוח |
| R15 | BGSM סוגר את הפער, או ש-GitHub מוסיפה תגים או מעלה את התקרה של 32 | LOW | [דוח §6] | המטרה שימוש עצמי; ייצוא JSON מאפשר מעבר לכלי אחר |
| R16 | ביצועים בחשבון גדול | MEDIUM | [BE ראיות] (BGSM משתמש בטבלה וירטואלית) | וירטואליזציה של רשת הכרטיסים ושל הרשימה הצפופה, כרטיסים בגובה קבוע, ובדיקות תקציב ל-10,000 רשומות בשני המצבים (T2.15, T2.20) |
| R17 | תופעות לוואי של ה-spikes על החשבון האמיתי | LOW | Phase 0 | רשימות פרטיות `zz-spike-`; ניקוי; dry-run; burst רק באישור |
| R18 | סטיית שעון בין מכשירים | LOW | – | חותמות זמן מונוטוניות ואזהרה |
| R19 | חשיפת פרטים אישיים ב-repo ציבורי (חומרי המחקר) | LOW | הבריף | `.gitignore` לחומרי המחקר; סקירה ב-P10 |
| R20 | שעון קיץ ואזורי זמן בתזכורות | LOW | – | UTC, date-fns ובדיקות למעברי שעון |
| R21 | URL זדוני (`javascript:`, `data:` ודומיהם) מגיע דרך ייבוא, Gist או הודעה ומופעל בלחיצה | HIGH | FR-17, 3.10 | `link-schema` אחד בכל גבול (UI, ייבוא, Gist, הודעות) עם allowlist של `http:` ו-`https:` אחרי parse עם `URL`; הצגה רק כ-`<a>` דרך React עם `rel="noopener noreferrer"`; בדיקות רגרסיה לכל scheme אסור (T3.16, T3.21, T7.16, T8.13) |
| R22 | עדכון שמוסיף הרשאות (`activeTab`, `contextMenus`) מציג אזהרה או משבית את התוסף עד אישור | LOW | [הנחה — לאימות: A36] | שתי ההרשאות לא אמורות להציג אזהרה; בדיקה בעדכון של חבילה ארוזה בשלושת הדפדפנים (T7.20); אם מופיעה אזהרה – להעביר את ההרשאה ל-`optional_permissions` ולבקש אותה בשימוש הראשון בשמירה המהירה |
| R23 | המשתמש מתייחס לקישורים כגיבוי של קבצים, ומאבד חומר כשהקובץ נמחק או שהשיתוף בוטל | LOW | FR-17, 2.3 | הממשק אומר "קישור רק מצביע, ולא נשמר עותק"; העלאה ואחסון של קבצים ובדיקת קישורים שבורים – לא בתכולה (2.3) |
| R24 | קישורי שיתוף ש"כל מי שיש לו את הקישור" יכול לפתוח (Drive, צ'אטים משותפים) נחשפים דרך קובץ הייצוא או ה-Gist הסודי | MEDIUM | [הנחה — לאימות: A11], 3.7 | אזהרת "סודי אינו פרטי" מזכירה קישורים במפורש; אזהרה גם בייצוא; הצפנת ה-Gist – later |
| R25 | מעגלים, תיקיות יתומות וחריגת עומק בעץ התיקיות אחרי סנכרון של העברות ומחיקות מקבילות | MEDIUM | FR-18, 3.7 | `repairTree` דטרמיניסטי אחרי כל מיזוג ובייבוא במצב merge: התיקייה שעודכנה אחרונה במעגל, תיקייה יתומה ותיקייה ברמה 5 עוברות לרמה העליונה; רשומת אבחון והודעה חד-פעמית; בדיקת העברות מקבילות (T8.14) |
| R26 | עץ עמוק פוגע בשימושיות ובניווט מהמקלדת | LOW | FR-18 | תקרת עומק של 4 (D41); פירורי לחם; קיפול ופתיחה; סינון שכולל צאצאים (D43) |
| R27 | השיקוף השטוח ל-Lists מאבד את ההיררכיה ב-GitHub | LOW | FR-18, [דוח §1] | מתועד בממשק ובסעיף 3.8: ההיררכיה נשמרת בתוסף, בייצוא ה-JSON וב-Gist, וב-GitHub נשמרת רק החברות (D44) |
| R28 | secondary rate limits כשמסמנים בכוכב ריפוזיטוריז רבים בייבוא | MEDIUM | [GNF Q10], FR-19 | bucket משותף (60 לדקה, 450 לשעה) לכוכבים, ל-unstar ול-Lists; התקדמות גלויה; המשך אחרי הפעלה מחדש (`import:resume`); 403 משני → המתנה (T7.23) |
| R29 | ריפוזיטוריז שמורים לא נראים ב-GitHub, והמשתמש שוכח שהם לא בכוכב | LOW | FR-19 | סימנייה בשורה ובדף הריפו; פילטר "שמורים בתוסף"; הערה ב-preview של Lists; "סימון בכוכב ב-GitHub" בלחיצה (T3.25) |
| R30 | דפי ארגון ודפי משתמש שונים בנתיבים ובמבנה | MEDIUM | [BE KQ5], FR-19 | הרשימה מה-API ולא מה-DOM; הכפתור ב-`InjectToolbar`, בלי עוגן DOM; בדיקות זיהוי נתיב לכל הווריאציות ולנתיבים השמורים (T7.21) |
| R31 | ארגון גדול עם מאות ריפוזיטוריז | LOW | FR-19 | דפדוף של 100 לעמוד, picker וירטואלי, ועד 500 פריטים לייבוא אחד (T7.22) |
| R32 | GitHub משנה את ה-attributes של מצב הצבע, וה-UI המוזרק מוצג בערכה הלא נכונה | LOW | [הנחה — לאימות: A42], D53 | fallback ל-`prefers-color-scheme` ורשומה באבחון; ה-attributes מוגדרים במקום אחד; ה-workflow השבועי של DOM drift בודק גם אותם (T7.27) |
| R33 | הפונטים מגדילים את החבילה, או שחסר בהם גליף | LOW | D54 | woff2, subsets ורק המשקלים שבשימוש; fallback לפונטי מערכת; בדיקות ה-build וה-zip ב-CI (T1.18, T10.12) |
| R34 | ניגודיות חלשה בערכה הכהה או בצבע ההדגשה | LOW | D50, D51, NFR-09 | בדיקת יחידה של ניגודיות AA לכל זוג טקסט-רקע בשתי הערכות (T1.17); צבע ההדגשה רק לשלושה מצבים |
| R35 | רגרסיות LTR כשהפיתוח היומיומי נעשה בעברית | LOW | FR-16 | `react/jsx-no-literals` (T1.19); utilities לוגיים בלבד (T1.06); E2E בשתי השפות בכל משטח (T7.28) |

---

## 8. שאלות פתוחות והנחות לאימות

כל ההחלטות המוצריות נמצאות כברירות מחדל בסעיף 4, ואפשר לשנות אותן באישור. הטבלה כאן מרכזת טענות טכניות שלא מופיעות במחקר.

| ID | הנחה — לאימות | השפעה | איך מאמתים |
|---|---|---|---|
| A1 | התמדת `chrome.alarms` בין הפעלות של הדפדפן לא מובטחת. המחזור המינימלי ב-Chrome הוא 30 שניות (נמסר בבריף) | 3.5, 3.6, P2, P5 | T5.10 ידני; תיעוד Chrome |
| A2 | Playwright טוען תוספים רק ב-Chromium, דרך persistent context. לא ודאי שזה עובד headless (נמסר בבריף) | D6, CI | T1.12, ריצה ב-CI |
| A3 | יירוט בקשות של service worker ב-Playwright לא אמין, ולכן E2E משתמש בשרת mock דרך `WXT_GITHUB_API_BASE` | T2.17 | T2.17 |
| A4 | רשימות REST מחזירות `node_id` | 3.3, P9 | S6 |
| A5 | `parent` ו-`source` לא מוחזרים בתשובות של רשימה | 3.3, P11 | S6 |
| A6 | תשובת 304 לבקשה מותנית לא נספרת במגבלה הראשית | 3.5 | S6 |
| A7 | `since` ב-`/user/repos` פירושו "עודכנו אחרי" | 3.5 | S6 |
| A8 | ה-`id` המספרי של ריפו יציב בשינוי שם ובהעברה | 3.3 | בדיקה ידנית: שינוי שם של ריפו בדיקה ב-P2 |
| A9 | סימון כוכב מחדש (undo של unstar) מאפס את `starred_at` | P6 | S2 |
| A10 | unstar מוציא את הריפו מ-Lists | P6, P9 | S2 |
| A11 | Gist סודי אינו פרטי – כל מי שמחזיק ב-URL יכול לקרוא | 3.7 | S7 |
| A12 | נקודות הקצה `POST`/`GET`/`PATCH /gists`, ומגבלות הגודל, `truncated` ו-`raw_url` | 3.7, P8 | S7 |
| A13 | לא ידוע אם ריפו פרטי ברשימה ציבורית חושף את קיומו | 3.8 | לא נבדק; התכנון נמנע מהמצב הזה |
| A14 | `unlimitedStorage` ו-`persist()` מגינים על ה-IndexedDB של התוסף מפינוי. הסרת התוסף מוחקת את הנתונים | R8 | תיעוד הדפדפנים ובדיקה ידנית ב-P10 |
| A15 | content scripts קוראים `chrome.storage.local` כברירת מחדל, ו-`setAccessLevel` אולי מגביל את זה | 3.10 | תיעוד; ניסוי ב-P7 (2026-11-03: הקריאה ל-`setAccessLevel` נוספה עם זיהוי תכונה, ו-`capture.pending` עבר ל-`storage.session`; לאמת בכל דפדפן שהגישה מוגבלת, ושב-Firefox `storage.session` לא נגיש ל-content scripts – ב-T7.13.) |
| A16 | ב-Firefox MV3: רקע כ-event page; host permissions עשויות לדרוש הענקה בזמן ריצה; side panel ממומש כ-`sidebar_action` | 3.1, P10 | smoke ב-P10 |
| A17 | התראות ב-Firefox לא תומכות בכפתורים | 3.6, P10 | P10 |
| A18 | github.com משתמש בניווט soft. אופן הניווט ועוגני ה-DOM שונים בין משתמש מחובר לבין צפייה ציבורית | P7 | T7.02, T7.05, T7.13 |
| A19 | Web Locks API זמין ומשותף בין ה-service worker לבין דפי התוסף | 3.5 | T2.09 (יש fallback עם TTL) |
| A20 | `liveQuery` של Dexie מתעדכן גם בין הקשרים | 3.2 | T2.15 (יש fallback `db/changed`) |
| A21 | קידומות הטוקן הן `github_pat_` (fine-grained) ו-`ghp_` (classic) | T2.07 | משמש רק לאזהרה רכה, לא לחסימה |
| A22 | `GET /user` עובד עם טוקן fine-grained בלי הרשאה נוספת | 3.9 | S4 |
| A23 | Node בגרסה 22.18 / 23.6 ומעלה מריץ קובצי `.ts` עם type stripping | P0 | T0.03 (fallback: `npx tsx`) |
| A24 | WXT בונה ל-Firefox כ-MV2 אלא אם מוגדר `manifestVersion: 3`, ותומך ב-`-b edge` | P1 | T1.03 |
| A25 | מדיניות החנויות: CWS דורש privacy policy, הצדקה לכל הרשאה ודמי רישום. AMO דורש קוד מקור לבנייה ממוזערת והצהרת איסוף נתונים | P10 | P10 |
| A26 | `tabs.create` עובד בלי הרשאת `tabs`, ו-`notifications` נתמכת כהרשאה אופציונלית ב-Chrome וב-Firefox | 3.1, 3.6 | T1.11, T5.06 |
| A27 | GraphQL של GitHub מחזיר שגיאות עם HTTP 200 ומערך `errors` | P9 | T9.04 |
| A28 | תשובות של secondary rate limit כוללות `retry-after` | 3.5 | T2.05 |
| A29 | IndexedDB לא מאנדקס ערכים בוליאניים או null | 3.4 | T5.04 |
| A30 | `z.object` של Zod משמיט מפתחות לא מוכרים כברירת מחדל | 3.3 | T2.04 |
| A31 | scope `user` בטוקן classic נותן גישה לפרופיל בלבד, לא לריפוזיטוריז | 3.8 | S1 ותיעוד |
| A32 | Chrome מגביל את מספר ה-alarms הפעילים | D17 | התכנון לא תלוי בזה |
| A33 | שם בדפוס "X for GitHub" מותר במדיניות סימני המסחר של החנויות | D37 | P10 |
| A34 | Node 24.x הוא ה-LTS הנוכחי | D32 | T1.03 |
| A35 | פרטי ICS (RFC 5545), API התזכורות של Raindrop, ה-API של Todoist, ו-device flow ל-GitHub App עם הרשאות fine-grained | P11 | P11 |
| A36 | הוספת `activeTab` ו-`contextMenus` לא מציגה אזהרת הרשאות בהתקנה או בעדכון, ולא משביתה את התוסף עד אישור, ב-Chrome, ב-Edge וב-Firefox | 3.9, D12, D40, R22 | תיעוד אזהרות ההרשאה של כל דפדפן; T7.20 (עדכון של חבילה ארוזה, כי טעינה unpacked לא מציגה אזהרות) |
| A37 | לחיצה על פריט בתפריט ההקשר מעניקה `activeTab` ללשונית, ולכן `tab.url` ו-`tab.title` קריאים ב-`contextMenus.onClicked`; כך גם לחיצה על האייקון שפותחת את ה-popup | 3.2, P7 | T7.17, T7.18 (fake browser), T7.20 (ידני) |
| A38 | Firefox MV3 תומך ב-`activeTab`, ב-`contextMenus` (לצד `menus`) וב-`action.default_popup` באותה התנהגות; ייתכן שפריטי התפריט צריכים רישום מחדש ב-`runtime.onStartup` | 3.9, P7, P10 | T7.20; smoke ב-P10 (T10.09) |
| A39 | Playwright לא יכול ללחוץ על האייקון בסרגל הכלים או על תפריט ההקשר של הדפדפן. לכן ה-E2E זורע `capture.pending` דרך `serviceWorker.evaluate()` ופותח את `popup.html` כדף, וההענקה האמיתית של `activeTab` נבדקת ידנית | P7 | T7.19, T7.20 |
| A40 | `GET /users/{owner}` (השדה `type`), `GET /orgs/{org}/repos` ו-`GET /users/{user}/repos` עובדים עם טוקן fine-grained לבעלים ציבוריים, בלי הרשאה נוספת | FR-19, 3.5, 3.9 | msw ב-T7.21; T7.26 (ידני) מול ארגון ציבורי |
| A41 | GraphQL `nodes(ids:)` מקבל את ה-`node_id` של REST, מחזיר `null` לריפו שנמחק או שאין אליו גישה, ועולה בערך נקודה אחת לכל 100 ריפוזיטוריז, כך שהרענון של N שמורים נשאר הרחק מהתקציב | 3.5, FR-19 | msw ב-T3.24; מדידת `rateLimit { cost }` ב-T7.26 |
| A42 | GitHub מציבה את מצב הצבע על `<html>`: `data-color-mode` (`light`, `dark` או `auto`) ו-`data-light-theme` ו-`data-dark-theme`. ב-`auto` המצב בפועל לפי `prefers-color-scheme`, ושינוי מצב קורה בזמן ריצה בלי טעינה מחדש | D53, P7 | fixtures של `<html>` בשלושת המצבים, שנלכדים ידנית (כמו ב-T7.02); בדיקות T7.27; ה-workflow של DOM drift |

---

## 9. הערכת מורכבות כוללת

ההערכה היא [ברירת מחדל]: מפתח אחד עם עזרת AI, כולל TDD וסקירות, ובלי זמן ההמתנה לאישור בחנויות.

| שלב | תוכן | מורכבות | שעות | מצטבר |
|---|---|---|---|---|
| P0 | Spikes | Low–Medium | 6–8 | 6–8 |
| P1 | Scaffold + CI + בסיס העיצוב | Medium | 10–16 | 16–24 |
| P2 | Auth, סנכרון, לוח בקרה (כרטיסים ורשימה צפופה) | High | 27–36 | 43–60 (חיפוש מאוחד, קריאה בלבד) |
| P3 | תגים, הערות, קישורים, שמורים בתוסף, ייצוא/ייבוא | Medium–High | 24–32 | 67–92 (**MVP אישי**) |
| P4 | תיקיות, תת-תיקיות, "לא מסווג", קישורי תיקייה, קיבוץ לפי בעלים | Medium | 19–27 | 86–119 |
| P5 | תאריכי מעקב + תזכורות | Medium | 14–18 | 100–137 (**MVP עם הבידול**) |
| P6 | bulk + undo + auto-tag | High | 17–23 | 117–160 |
| P7 | הזרקות + שמירת טאב + ייבוא מדף בעלים | High | 26–38 | 143–198 |
| P8 | Gist sync | High | 20–28 | 163–226 |
| P9 | Lists write-back | High | 21–30 | 184–256 |
| P10 | אריזה וחנויות | Medium | 10–15 | **194–271 (ליבה)** |
| P11 | later (אופציונלי) | Medium | 12–20 | 206–291 |

FR-17 עד FR-20 (2026-11-02) הוסיפו לליבה 24–36 שעות: FR-17 – 8–12 (P3 +3–4, P4 +1–2, P7 +3–5, P8 +1); FR-18 – 6–9 (P4 +4–6, P8 +1–2, P9 +1); FR-19 – 8–12 (P3 +3–4, P6 +1, P7 +4–5, P8 +0–1, P9 +0–1); FR-20 – 2–3 (P4). הליבה של FR-19 ב-P3 ולא ב-P2, כי מצב השמירה הוא נתון משתמש עם `SyncMeta` (מ-P3) והוא נכנס לאותו `ExportFile` v2; ההוספה מדף בעלים ב-P7, כי היא הזרקה; FR-20 ב-P4, כי סרגל הצד נבנה שם. סבב 4 (סגנון "קטלוג", ערכה כהה, רשת כרטיסים ובדיקת LTR) הוסיף לליבה עוד 8–13 שעות, לפי הערכה [ברירת מחדל]: P1 +2–4, P2 +3–4, P7 +3–4, P10 +0–1. סעיף 10 כולל עכשיו 202 משימות: 157 במקור, 15 של FR-17, 8 של FR-18, 13 של FR-19, 1 של FR-20 ו-8 של סבב 4.

---

## 10. Implementation Task List

**איך לקרוא את הרשימה:**
- כל משימה מבוצעת לפי הסדר.
- "RED→GREEN" פירושו: קודם כותבים את קובץ הבדיקה, ומוודאים שהוא נכשל בלי מימוש. רק אז כותבים מימוש מינימלי ומבצעים refactor.
- **[ידני — עצירה]** פירושו שהמבצע האוטומטי עוצר ומבקש מהמשתמש לבצע את הצעד.
- **[תלוי Gn]** פירושו שצריך קודם לבדוק את התוצאה ביומן ה-spikes.
- כל שלב נגמר ב-PR ובעצירה לסקירה אנושית. אין merge אוטומטי.
- משימות שנוספו ב-2026-11-02 (FR-17 עד FR-20, וסבב 4) ממוספרות אחרי המשימה האחרונה של השלב, אבל מופיעות במקום שבו הן מבוצעות: לפני השער של השלב, ולפני הבדיקות הידניות שקודמות לשער (P7, P8, P9, P10). הסדר לביצוע הוא סדר ההופעה.

### Phase 0 — Spikes
- [x] **T0.01** ליצור `.gitignore` מינימלי בשורש עם `.env*`, `!.env.example`, `spikes/out/`, `node_modules/`. קבלה: ארבעת הדפוסים בקובץ. (בוצע 2026-11-03, יחד עם T1.01. לפני T0.02: `git switch -c chore/p0-spikes`.)
- [x] **T0.02** ליצור `.env.example` עם שמות המשתנים מסעיף Phase 0 בלבד, בלי ערכים. קבלה: אין בקובץ אף ערך. (בוצע 2026-11-03.)
- [x] **T0.03** לכתוב את `spikes/lib/gh.ts`: טוקן לפי שם משתנה, REST ו-GraphQL עם `X-GitHub-Api-Version: 2026-03-10`, `--dry-run` כברירת מחדל ו-`--confirm` למוטציות, השמטה של `Authorization` מכל פלט, וכתיבה ל-`spikes/out/<id>.json`. קבלה: הרצה בלי טוקן נכשלת בהודעה ברורה, בלי ערך של טוקן. (בוצע 2026-11-03.)
- [x] **T0.04** לכתוב את `spikes/cleanup.ts`, שמוחק רשימות `zz-spike-*` ו-Gists שהתיאור שלהם מתחיל ב-`zz-spike`. קבלה: ב-`--dry-run` מדפיס את מה שהיה נמחק. (בוצע 2026-11-03.)
- [x] **T0.05** לכתוב את `spikes/s1-lists-token-permissions.ts`. קבלה: `--dry-run` מדפיס את המטריצה של טוקן מול פעולה, בלי לשלוח מוטציות. (בוצע 2026-11-03.)
- [x] **T0.06** לכתוב את `spikes/s2-lists-autostar-replace-all.ts`, עם ניקוי ב-`finally`. קבלה: `--dry-run` מדפיס את כל הצעדים, כולל הניקוי ושחזור מצב הכוכב. (בוצע 2026-11-03.)
- [x] **T0.07** לכתוב את `spikes/s3-lists-secondary-limit.ts`: שלב A עם עד 20 מוטציות, ושלב B רק עם `--burst --confirm`. קבלה: בלי `--burst` לא מתוכננות יותר מ-20 מוטציות. (בוצע 2026-11-03.)
- [x] **T0.08** לכתוב את `spikes/s4-user-repos-private-permission.ts` (קריאה בלבד). קבלה: לכל טוקן מודפס אם הוחזרו `private: true` ו-`fork: true`, ואם `GET /user` הצליח. (בוצע 2026-11-03.)
- [x] **T0.09** לכתוב את `spikes/s5-graphql-overlimit.ts` (קריאה בלבד). קבלה: מודפסים רק `isOverLimit` והשוויון בין GraphQL ל-REST, בלי מספרים. (בוצע 2026-11-03.)
- [x] **T0.10** לכתוב את `spikes/s6-rest-fields-etag.ts` (קריאה בלבד). קבלה: מודפסים נוכחות השדות, תוצאת ה-304, ההפרש ב-`x-ratelimit-remaining` וההתנהגות של `since`. (בוצע 2026-11-03.)
- [x] **T0.11** לכתוב את `spikes/s7-gist-limits.ts`. קבלה: `--dry-run` מדפיס את התוכנית: יצירה, 4 גדלים, קריאה חוזרת, קריאה בלי אימות ומחיקה. (בוצע 2026-11-03.)
- [ ] **T0.12** [ידני — עצירה] המשתמש יוצר את טוקני ה-spike עם תפוגה של 7 ימים, וממלא את `.env`. קבלה: המשתמש מאשר. (ממתין למשתמש: דורש טוקנים והרצה אמיתית.)
- [ ] **T0.13** [ידני] להריץ את S4, S5 ו-S6 ולמלא את שורותיהם ביומן ה-spikes. קבלה: עמודת "תשובה" מלאה, בלי handle ובלי מספרי חשבון. (ממתין למשתמש: דורש טוקנים והרצה אמיתית.)
- [ ] **T0.14** [ידני] להריץ את S1, S2 ו-S7 עם `--confirm`, ואחריהם `spikes/cleanup.ts --confirm`. קבלה: השורות מלאות, אין `zz-spike-*` ב-GitHub, ומצב הכוכב של `SPIKE_TEST_REPO` שוחזר. (ממתין למשתמש: דורש טוקנים והרצה אמיתית.)
- [ ] **T0.15** [ידני] להריץ את S3 שלב A, ואת שלב B רק באישור מפורש. קבלה: השורה מלאה וערכי ה-throttle נבחרו. (ממתין למשתמש: דורש טוקנים והרצה אמיתית.)
- [ ] **T0.16** לעדכן את ה-PRD: להכריע ב-G1–G7, לעדכן את סעיף 4 ולסמן את השלבים התלויים. קבלה: לא נשאר "טרם הורץ" בלי נימוק. (חלקי, 2026-11-03: ברירות מחדל זמניות נרשמו ביומן; ההכרעה אחרי הרצת ה-spikes.)
- [ ] **T0.17** [ידני — עצירה] לבטל את כל טוקני ה-spike ב-GitHub. קבלה: המשתמש מאשר. (ממתין למשתמש: דורש טוקנים והרצה אמיתית.)

### Phase 1 — Scaffold + CI
- [x] **T1.01** להרחיב את `.gitignore` (`.output/`, `.wxt/`, `coverage/`, `playwright-report/`, `test-results/`, `research_notes/`, `reports/`), ואז `git init -b main`. קבלה: `git status --ignored` מציג את `.env`, `spikes/out/`, `research_notes/` ו-`reports/` כ-ignored. (בוצע 2026-11-03. נבדק ב-`git check-ignore`, כי `.env` ו-`spikes/out/` עוד לא קיימים.)
- [x] **T1.02** commit bootstrap יחיד על `main` עם `.gitignore`, `LICENSE` (MIT, `<COPYRIGHT HOLDER>`) ו-`PRD.md`, בהודעה `chore: initial commit`. אחריו `git switch -c chore/p1-scaffold`. קבלה: על `main` יש בדיוק commit אחד. (ה-commit בוצע 2026-11-03. את `git switch -c chore/p1-scaffold` מבצעים בתחילת P1, מ-`main` המעודכן, לפני T1.03.) (בוצע 2026-11-03.) (סטייה: הענף `chore/p1-scaffold` נוצר מקצה `chore/p0-spikes` ולא מ-`main`, כי P0 עוד לא מוזג ל-`main`.)
- [x] **T1.03** scaffold של WXT + React + TS ב-pnpm, עם `srcDir: 'src'` ו-`manifestVersion: 3` לכל הדפדפנים. קבלה: `wxt build -b chrome` ו-`-b firefox` מפיקים manifest עם `"manifest_version": 3`. (בוצע 2026-11-03.) (סטייה: ה-manifest של Firefox כולל כבר עכשיו `browser_specific_settings.gecko.id` = `repo-organizer@example.invalid`, שתוכנן ל-P10, כי `web-ext lint` נכשל בלעדיו ב-MV3 (ADDON_ID_REQUIRED).)
- [x] **T1.04** `tsconfig.json` strict (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`) וסקריפט `typecheck`. קבלה: `pnpm typecheck` עובר. (בוצע 2026-11-03.)
- [x] **T1.05** `eslint.config.js` עם כללי D36, איסור על ייבוא `features/auth` מ-`entrypoints/github.content/**` והחרגה של `spikes/`; Prettier; סקריפטים. קבלה: קובץ זמני עם `console.log` ו-`arr.push()` נכשל ב-lint, ואז נמחק. (בוצע 2026-11-03.) (2026-11-03, סקירת השער: הכלל חל עכשיו על שתי הצורות של content script ב-WXT, `src/entrypoints/*.content.{ts,tsx}` ו-`src/entrypoints/*.content/**`, כפי שמראים `eslint --print-config` ו-`tests/static/eslint-guards.test.ts`. ייבוא עקיף של קוד auth דרך מודול משותף לא נתפס ב-lint, ולכן ב-P7 תתווסף בדיקת build שה-bundle של ה-content script לא כולל קוד auth.)
- [x] **T1.06** Tailwind בלוח הבקרה, עם utilities לוגיים בלבד. קבלה: מסך הדמו נראה נכון גם ב-`dir="rtl"` וגם ב-`dir="ltr"`. (בוצע 2026-11-03. נבדק בצילומי המסך של ה-E2E, בעברית ובאנגלית ובשתי הערכות; הבדיקה הסטטית ב-`tests/static/logical-layout.test.ts`.)
- [x] **T1.07** `vitest.config.ts` (node ו-jsdom), `tests/setup/vitest.setup.ts` (`fake-indexeddb/auto`, msw), וספי כיסוי של 80 על `src/features/**` ו-`src/shared/**`. קבלה: בדיקת הדוגמה עוברת, וכיסוי מתחת לסף מכשיל את `pnpm test:coverage`. (בוצע 2026-11-03.)
- [x] **T1.08** RED→GREEN: `src/shared/logger.ts` (פלט רק ב-DEV, ring buffer של 200 רשומות). קבלה: הבדיקות עוברות, ואין `console.log` ב-`.output/chrome-mv3`. (בוצע 2026-11-03.)
- [x] **T1.09** RED→GREEN: `src/shared/result.ts` (`ApiResponse<T>`), `src/shared/time/clock.ts`, `src/shared/hooks/use-debounce.ts`. קבלה: הבדיקות עוברות. (בוצע 2026-11-03.)
- [x] **T1.10** RED→GREEN: `src/shared/i18n/` (`en.ts` ו-`he.ts` עם אותם מפתחות, נאכפים בטיפוס; `use-t.ts`; `direction.ts`). קבלה: מפתח שחסר ב-`he.ts` הוא שגיאת קומפילציה, ו-`direction('he') === 'rtl'`. (בוצע 2026-11-03.)
- [x] **T1.11** entrypoints: `background.ts` (לחיצה על האייקון פותחת את `dashboard.html`), `dashboard/` (מסך עם מתג שפה), `options/` (הפניה). קבלה: build לשלושת הדפדפנים עובר. (בוצע 2026-11-03. לשונית לוח שכבר פתוחה עוברת לקדמה דרך `runtime.getContexts`, בלי הרשאת `tabs`; בלעדיה נפתחת לשונית חדשה.)
- [x] **T1.12** `playwright.config.ts`, `tests/e2e/fixtures.ts` (`launchPersistentContext` עם `--load-extension` ושליפת ה-extension id) ו-`dashboard-smoke.spec.ts`. קבלה: הבדיקה עוברת מקומית. (בוצע 2026-11-03. 4 בדיקות עוברות headless עם `channel: 'chromium'`, כך ש-A2 אומתה מקומית.)
- [x] **T1.13** husky, lint-staged ו-commitlint, ו-`pre-commit` שחוסם commit על `main`. קבלה: `git commit -m "bad"` נדחה, וכך גם commit על `main`. (בוצע 2026-11-03.) (2026-11-03, סקירת השער: נוספו `pre-push`, שחוסם כל push שמעדכן או מוחק את `main` ב-remote, ו-`pre-merge-commit`, שחוסם merge commit על `main`; `pre-commit` חוסם גם commit בזמן rebase של `main`. נבדק בשכפול זמני עם remote מקומי. ב-`main` של היום (commit ה-bootstrap) אין קבצי `.husky`, ולכן כש-`main` עצמו checked out ההגנה פועלת רק אחרי שה-PR של P1 ימוזג.)
- [x] **T1.14** `.github/workflows/ci.yml` בשלושה jobs, כדי להישאר במכסה החינמית (D55; כל job מעוגל לדקה שלמה ומתקין תלויות מחדש): `checks` (lint, typecheck, unit + כיסוי, gitleaks), `build` (chrome, edge ו-firefox ברצף, ואחריהם `web-ext lint`) ו-`e2e` (`continue-on-error: true`). טריגרים: `pull_request` ו-push ל-`main` בלבד, עם `concurrency` ו-`cancel-in-progress`; רק `ubuntu-latest`; cache של pnpm; artifacts עם `retention-days: 7`. `.github/dependabot.yml` חודשי, עם קיבוץ עדכונים. קבלה: הקבצים עוברים `actionlint`, ויש בהם הטריגרים וה-concurrency האלה. (בוצע 2026-11-03.) (סטייה: `actionlint` לא מותקן מקומית ולא הורץ; שני הקבצים נבדקו בפרסר YAML במצב strict וב-Prettier, וכך גם המבנה: 3 jobs, הטריגרים וה-concurrency.) (2026-11-03, סקירת השער: כל action נעוץ ל-SHA מלא עם הערת גרסה, בכל checkout יש `persist-credentials: false`, `web-ext` 10.8.0 הוא devDependency מדויקת שרצה ב-`pnpm exec`, וה-job של e2e לא בונה פעמיים.)
- [ ] **T1.15** push של הענף ל-repo הפרטי (ה-repo נוצר ו-`main` נדחף ב-2026-11-03). בלי branch protection (D55). [ידני, מומלץ] לוודא בהגדרות החיוב של GitHub שתקציב Actions הוא 0$. קבלה: CI ירוק על הענף. (ממתין למשתמש: push של הענף; הלילה בלי push.)
- [x] **T1.17** RED→GREEN: בסיס העיצוב "קטלוג" (D50) ב-Tailwind וב-`shared/ui/theme/{theme,use-theme}.ts`: שחור-לבן, צורות מרובעות, כרטיס אינדקס כרכיב בסיס, צבע הדגשה יחיד שזמין רק דרך שלושה מצבים (נבחר, פעיל, due היום), וערכה בהירה וכהה דרך `data-theme` על השורש (`system` לפי `prefers-color-scheme`, D51). קבלה: `resolveTheme` מחזיר בהיר או כהה לכל הגדרה, גם כש-`prefers-color-scheme` משתנה בזמן ריצה; יחס ניגודיות של לפחות 4.5:1 לכל זוג טקסט-רקע בשתי הערכות (בדיקת יחידה על הטוקנים); בדיקה סטטית מכשילה שימוש בצבע ההדגשה מחוץ לשלושת המצבים; מסך הדמו נראה נכון בשתי הערכות, ב-RTL וב-LTR, ונפתח בלי הבהוב של ערכה שגויה. (בוצע 2026-11-03. בלי הבהוב: עד ש-React כותב `data-theme`, ה-CSS עוקב אחרי `prefers-color-scheme`, שהוא בדיוק מה ש-`system`, ברירת המחדל, מחזיר, וההגדרה עוד לא נשמרת. כש-T2.19 ישמור בחירה מפורשת, צריך להוסיף mirror סינכרוני שלה ב-`localStorage` וסקריפט boot חיצוני ב-`<head>`.) (סטייה: גבול הכרטיס בערכה הכהה הוא `#666666` ולא `#606060`, כי `#606060` נותן רק 2.85:1 מול הכרטיס, מתחת ל-3:1 של WCAG 1.4.11. נוספה בדיקה של 3:1 למסגרת, לגבול הכרטיס ולטבעת הפוקוס.)
- [x] **T1.18** הפונטים בחבילה (D54): Secular One לכותרות, Heebo לממשק ו-Space Mono לקוד ולמזהים, כקובצי woff2 (subsets עברית ולטינית לפי מה שכל משפחה צריכה, ורק המשקלים שבשימוש), `@font-face` מקומי, קובצי רישיון OFL בחבילה, ו-`font-src 'self'` ב-CSP של דפי התוסף. קבלה: ה-build לשלושת הדפדפנים כולל את קובצי ה-woff2 ואת רישיונות ה-OFL; חיפוש ב-`.output` לא מוצא `fonts.googleapis.com` או `fonts.gstatic.com`; ב-E2E של הלוח אין אף בקשת רשת לפונט חיצוני; טקסט בעברית ובלטינית מוצג בפונטים הנכונים. (בוצע 2026-11-03. הבדיקות רצות ב-`pnpm check:build`, בסוף `pnpm build:all`.) (סטייה: כללי `@font-face` משלנו ב-`src/assets/fonts/fonts.css` ולא קובצי ה-subset CSS של `@fontsource`, כי הם מפנים גם לקובצי `.woff` ואין בהם `unicode-range`. קובצי ה-woff2 נלקחים מחבילות `@fontsource` בזמן ה-build ולא נשמרים ב-`src/assets/fonts` כמו בסעיף 3.11, ורישיונות ה-OFL נמצאים ב-`public/licenses/`. ב-`wxt` (dev) ה-CSP מוסיף `http://localhost:*` ל-`font-src`, כי שרת הפיתוח מגיש את הפונטים.) (2026-11-03, סקירת השער: ה-CSP של דפי התוסף הוא עכשיו `default-src 'self'; script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'; font-src 'self'`, ו-`pnpm check:build` משווה גם את `permissions`, `host_permissions`, `optional_permissions`, `optional_host_permissions`, `web_accessible_resources` ו-`content_scripts` של כל דפדפן לקובץ אחד, `scripts/manifest-expectations.ts`. ב-`wxt` (dev) נוספים `style-src 'self' 'unsafe-inline'` ו-`connect-src` לשרת הפיתוח, כי Vite מזריק את ה-CSS ומחזיק socket של HMR.)
- [x] **T1.19** כלל ESLint `react/jsx-no-literals` (D36) על `src/**/*.tsx`, כדי שכל מחרוזת גלויה תעבור דרך i18n ותהיה לה גם גרסה באנגלית (FR-16). קבלה: קובץ זמני עם מחרוזת עברית קשיחה ב-JSX נכשל ב-lint, ואז נמחק; מסך הדמו עובר את הכלל. (בוצע 2026-11-03.) (סטייה: קובצי `*.test.tsx` מוחרגים מהכלל, כי הם מרנדרים fixtures ולא טקסט של המוצר. נוסף כלל שאוסר מחרוזת קשיחה גם ב-`aria-label`, `title`, `placeholder`, `alt` וכדומה.)
- [ ] **T1.16** שער: code-reviewer, ו-PR `chore: scaffold extension, tooling and CI`. קבלה: ה-PR פתוח – עצירה לסקירה. (2026-11-03: סקירת קוד אוטומטית בוצעה: 0 קריטי, 0 גבוה, 9 בינוני ו-11 נמוך. תוקנו כל הבינוניים ו-L1-L9; L10 ו-L11 נדחו. ה-PR ממתין למשתמש.)

### Phase 2 — Auth, סנכרון הקורפוס ולוח בקרה
- [x] **T2.01** ענף `feat/p2-corpus-sync`; לבדוק ש-G4, G5 ו-G6 מוכרעים ביומן. קבלה: יש הכרעה, או ברירת מחדל שמרנית מתועדת. (בוצע 2026-11-03. G4, G5 ו-G6 לא הוכרעו, כי ה-spikes לא הורצו; הקוד משתמש בברירות המחדל הזמניות השמרניות מהיומן ומסמן כל שימוש בהערה `// Gate Gn interim default (spike not run yet)`: G4 – ה-onboarding מבקש את הסט הרחב, ו-`canWriteStars` של טוקן fine-grained הוא `false`; G5 – בלי GraphQL לקורפוס, רק REST עם Link pagination; G6 – `nodeId` הוא nullable, `topics` חסר נקרא כרשימה ריקה, בלי בקשות מותנות (גם `cache: 'no-store'`) ובלי `since`.) (סטייה: העבודה נעשתה בענף `wip/p2a` ב-worktree נפרד, במקביל לחלק B של P1, ולא בענף `feat/p2-corpus-sync`; המתאם יוצר את הענף בזמן המיזוג.)
- [x] **T2.02** RED→GREEN: `src/shared/db/{schema.ts,db.ts,types.ts}` (Dexie v1). קבלה: `db.test.ts` כותב וקורא ב-fake-indexeddb. (בוצע 2026-11-03. `DB_VERSIONS` מונה את כל גרסאות הסכמה, ושלב מאוחר מוסיף גרסה עם הטבלאות ו-`upgrade` אופציונלי; בדיקה מראה שנתוני v1 נשמרים במעבר ל-v2. סכמות Zod לרשומות `repos`, `syncState` ו-`meta`; `meta` מחזיק את `deviceId` ואת `schema`. `Repo.nodeId` הוא nullable לפי G6.)
- [x] **T2.03** RED→GREEN: `github-api/link-header.ts`. קבלה: הבדיקות של `next`, `last` והיעדר כותרת עוברות. (בוצע 2026-11-03.)
- [x] **T2.04** RED→GREEN: `github-api/schemas.ts`, עם fixtures סינתטיים ב-`tests/fixtures/github-api/`. קבלה: מפתחות לא מוכרים מושמטים, היעדר `has_downloads` תקין, ו-payload פגום נדחה. (בוצע 2026-11-03. פריט פגום בעמוד מדולג ומדווח לפי אינדקס ונתיב שדה, בלי ערכים.)
- [x] **T2.05** RED→GREEN: `github-api/{errors,rate-limit,http-client}.ts`. קבלה: בדיקות msw ל-401, ל-rate limit ראשי ומשני, ל-304 ולשגיאת רשת – עוברות. (בוצע 2026-11-03. ה-client מסרב ל-URL שלא על בסיס ה-API, כדי שהטוקן לא יצא ממנו; `WXT_GITHUB_API_BASE` לא תקין זורק שגיאה ביצירת ה-client במקום לפנות בשקט ל-GitHub האמיתי; http מותר רק ל-loopback (`localhost`, `127.0.0.1`).) (סטייה: ב-secondary rate limit ה-client ממתין במקום רק עד 10 שניות (ניתן להגדרה); המתנה ארוכה יותר, כולל 1, 2 ו-4 הדקות, חוזרת כ-`GitHubSecondaryRateLimitError` עם `retryAfterMs`, ומי שקורא מתזמן alarm, כי service worker לא יכול לישון דקות.)
- [x] **T2.06** RED→GREEN: `github-api/{starred-api,user-repos-api}.ts`. קבלה: נשלח header ה-star+json, ואין `type` יחד עם `affiliation` או `visibility`. (בוצע 2026-11-03. נוסף גם `isRepoStarred` (204/404) לאימות הסרות חשודות.) (סטייה: קובץ קטן נוסף, `github-api/repo-page.ts`, עם הטיפוס `RepoPage` והוולידציה פריט-פריט ששני ה-API משתפים.) (סטייה: רשימת הבעלות נקראת לפי `sort=created&direction=asc` ולא לפי `sort=pushed&direction=desc` של 3.5, כי push באמצע ריצה העביר ריפו לעמוד שכבר נקרא, וה-reconcile הסיר ממנו את הבעלות (סקירה M1). בסדר הזה push לא מזיז אף ריפו, וריפו חדש נוסף בסוף.)
- [x] **T2.07** RED→GREEN: `auth/{token-schema,token-obfuscation,token-store,verify-token}.ts`, לפי G4. קבלה: הטוקן לא נשמר כטקסט גלוי, ו-`verify-token` מחזיר `{ login, canReadPrivate, canWriteStars }`. (בוצע 2026-11-03. לפי ברירת המחדל הזמנית של G4: `canReadPrivate` הוא `true` רק אם חזר ריפו פרטי אחד לפחות, ולכן חשבון בלי ריפוזיטוריז פרטיים נקרא `false`; `canWriteStars` נקרא מ-`x-oauth-scopes` של טוקן classic (`repo` או `public_repo`), ובטוקן fine-grained הוא `false` עד כתיבת כוכב מוצלחת (P3, P7), כי אין בקשת קריאה שמראה את ההרשאה.)
- [x] **T2.08** RED→GREEN: `corpus/merge-repos.ts`. קבלה: dedupe לפי `id`, שינוי שם, `sources`, וקלטים מוקפאים לא משתנים. (בוצע 2026-11-03. פונקציה טהורה לפי `id`: כשעמוד חוזר על אותו ריפו, הפריט הראשון קובע; שינוי שם מעדכן רק את `fullName`, `ownerLogin` ו-`htmlUrl`; עמוד של ריפוזיטוריז בבעלות שומר את `starredAt`; ריפו `gone` שמופיע שוב ברשימה חוזר ל-`active`.)
- [x] **T2.09** RED→GREEN: `corpus/sync-lock.ts`. קבלה: משתי ריצות מקבילות רק אחת רצה, וה-fallback עם TTL עובד. (בוצע 2026-11-03. `navigator.locks` עם `ifAvailable`. בלי Web Locks: lease ב-`sync.lock` עם TTL של 2 דקות, שמי שמחזיק בו מחדש אחרי כל עמוד. אין compare-and-set ב-`storage.local`, ולכן ה-lease נקרא שוב אחרי 50ms והכותב האחרון זוכה; דגל בזיכרון מונע חפיפה בתוך אותו הקשר.)
- [x] **T2.10** RED→GREEN: `corpus/{corpus-sync,repo-store,sync-state-store}.ts`. קבלה: 5,000 כוכבים = 50 בקשות רשימה, וריצה קטועה ממשיכה מ-`nextUrl`. (בוצע 2026-11-03. כל עמוד נכתב יחד עם נקודת הביקורת בטרנזקציה אחת של Dexie. נקודת ביקורת טרייה ממשיכה עם אותו `runId`; נקודת ביקורת מעל 60 דקות, או כזו שלא על בסיס ה-API, מתחילה ריצה חדשה. סנכרון אינקרמנטלי לפני הסנכרון המלא הראשון, או כשריצה מלאה פתוחה, מריץ סנכרון מלא. `highWaterMark` זז רק בסוף ריצה שלמה. כשל שומר את הנתונים ואת נקודת הביקורת ומחזיר `retryAt`: איפוס ה-rate limit, `retry-after`, דקה לשגיאת רשת ול-5xx, ואף פעם לא ל-401.) (סטייה: ל-`SyncState` נוסף השדה `checkpointAt`, כי בלעדיו אי אפשר לאכוף את כלל 60 הדקות; v1 עוד לא שוחררה, ורשומה בלי השדה נקראת כ-`null`. `lastError.message` שומר מפתח i18n. החלקים המשותפים של ריצה (תלויות, תוצאות, שליפה וכתיבה של עמוד) בקובץ נוסף, `corpus/sync-run.ts`, כדי שהקבצים יישארו מתחת ל-400 שורות. סנכרון אינקרמנטלי לא שומר נקודת ביקורת: אחרי קטיעה הוא מתחיל שוב מעמוד 1.)
- [x] **T2.11** RED→GREEN: `corpus/reconcile.ts`. קבלה: הסרות נרשמות רק בריצה שלמה, עד 20 מאומתות, ו-`gone` בלי נתונים נמחק אחרי 30 יום. (בוצע 2026-11-03. הבדיקות נשלחות לפי סדר `id`, ומועמדים מעבר ל-20 מוסרים בלי בדיקה. בדיקה שנכשלה משאירה את הכוכב, ו-401 או rate limit עוצרים את שאר הבדיקות. ה-reconcile של הבעלות רץ בלי בדיקות. הניקוי של `gone` רץ בסוף סנכרון מלא שהושלם, לפי השעון המוזרק. בדיקת נתוני המשתמש (`UserDataProbe`) מוזרקת: ב-P2 אין נתוני משתמש, ו-P3 מחבר תגים, הערות, קישורים ושמורים.) (סטייה, בעקבות הסקירה H1: מועמד שלא נבדק, מעבר ל-20 הבדיקות או כל מועמד של הבעלות, כבר לא מוסר בריצה אחת. בפעם הראשונה הוא רק מסומן, והוא מוסר כשגם ריצה שלמה שנייה לא רואה אותו, ולכל היותר max(20, 5% מהמקור) בריצה. פריט שנכשל ב-Zod אבל יש לו `id` קריא נחשב כפריט שהריצה ראתה; פריט בלי `id` הופך את הריצה ללא נקייה (`skippedItems`), ואז לא מוסר אף מועמד שלא נבדק. 404 בבדיקה עדיין מסיר מיד. ההסרות נכתבות בטרנזקציה על רשומות שנקראו מחדש, וה-purge קורא, בודק ומוחק בטרנזקציה אחת עם טבלאות המשתמש, M7.)
- [x] **T2.12** RED→GREEN: `corpus/sync-scheduler.ts` והחיבור שלו ב-`background.ts`. קבלה: נוצרים `sync:incremental`, `sync:full` ו-`sync:resume`, ו-`ensureAlarms` רץ ב-`onStartup` וב-`onInstalled`. (בוצע 2026-11-03. `ensureAlarms` לא דוחה alarms קיימים. `sync:resume` קיים רק כשריצה מלאה פתוחה, ואחרי rate limit הוא זז לזמן האיפוס. הפעלת הדפדפן מריצה סנכרון מלא אם עברו 12 שעות מהקודם. בלי טוקן לא נשלחת אף בקשה, ואחרי 401 רק סנכרון ידני רץ. ב-`background.ts` מחוברים ה-router וה-handlers: `sync/start` (עונה מיד, והסנכרון ממשיך ברקע), `sync/cancel`, `sync/status` ו-`repos/list` (עד 500 רשומות לעמוד). ההתקדמות נכתבת ל-`sync.progress` אחרי כל עמוד.) (סטייה: שני קבצים נוספים, `corpus/sync-handlers.ts` עם ה-handlers של ההודעות ו-`corpus/sync-progress.ts` עם `sync.progress` לפי 3.2 ו-3.4. ההודעות `sync/status` ו-`repos/list` נוספו לפרוטוקול לפי הבריף, אף שאינן ברשימה של 3.2.)
- [x] **T2.13** RED→GREEN: `shared/messaging/{protocol,router,client}.ts`. קבלה: הודעה לא תקינה ושולח זר נדחים עם `{ success: false }`. (בוצע 2026-11-03. בפרוטוקול כרגע `sync/start` ו-`sync/cancel`, מדפי התוסף בלבד; ה-`error` בתשובה הוא מפתח i18n. ה-router עוד לא מחובר ב-`background.ts`; החיבור שייך ל-T2.12.)
- [x] **T2.14** RED→GREEN: `search/{repo-view,filters,sort,search,query-state}.ts`. קבלה: הפילטרים והמיונים של שלב 2 עובדים, ו-10,000 רשומות מעובדות תוך 50ms לכל היותר (ב-CI הסף פי 3). (בוצע 2026-11-03. פילטרים עם `any`, `only` או `exclude` ל-fork, archived, private ו-gone (ברירת המחדל של gone היא `exclude`), ופילטרים של שפות ושל מקור (כוכב או בעלות). מיון לפי `starred_at`, `pushed_at`, שם ומספר כוכבים, וערך חסר תמיד בסוף. החיפוש מתעלם מרישיות, מניקוד ומטעמים, מאותיות סופיות, מגרש וגרשיים ומסימני כיווניות. ה-hash הוא `#<route>?<params>`, ורק ערכים שאינם ברירת המחדל נכתבים. 10,000 רשומות מעובדות בכ-2ms.) (סטייה: בדיקת הביצועים בקובץ נפרד, `search/search-perf.test.ts`.)
- [x] **T2.15** RED→GREEN: רכיבי `dashboard-ui/*` – `RepoGrid.tsx` (רשת וירטואלית של כרטיסי אינדקס בגובה קבוע), `RepoCard.tsx`, `RepoRow.tsx` (מצב רשימה צפופה, שורה אחת לריפו) ו-`ViewModeToggle.tsx` (D52) – ו-`corpus/SyncStatus.tsx`. קבלה: בדיקות RTL ו-LTR עוברות, עם `<bdi>` ו-`dir="auto"`; בשני המצבים רק הפריטים הנראים (ועוד buffer) נמצאים ב-DOM; מספר העמודות ברשת משתנה עם רוחב החלון בלי לשבור את הגלילה; ניווט מהמקלדת בין כרטיסים ובין שורות. (בוצע 2026-11-03. `@tanstack/react-virtual` (D28) על גלילת החלון: שורות של כרטיסים בגובה קבוע, ורשימה צפופה של שורות בגובה 52px; ב-DOM רק השורות הנראות ועוד buffer של 2 שורות כרטיסים או 10 שורות רשימה (בבדיקות jsdom: עד 24 כרטיסים ועד 45 שורות מתוך 1,000). כל כרטיס ממוקם ב-`inset-inline-start` וב-`inset-block-start`, ולכן הרשת מתהפכת ב-RTL; מספר העמודות (300px לפחות) עוקב אחרי רוחב הרשימה דרך ResizeObserver. ניווט מקלדת ב-roving tabindex: חצים (מתהפכים ב-RTL), PageUp, PageDown, Home ו-End, והפריט הממוקד נשאר ב-DOM גם כשהוא יוצא מהחלון. השם ב-`<bdi dir="ltr">` והתיאור ב-`dir="auto"` בכרטיס, בשורה ובחלונית הפרטים. `SyncStatus` מציג התקדמות, שגיאה וזמן ניסיון חוזר, "סונכרן לפני X", כפתור "סנכרון עכשיו" (סנכרון מלא) שהופך ל"עצירה" בזמן ריצה, ואת תקציב ה-API מ-`GET /rate_limit` (`resources.core`). פתיחת הלוח שולחת `sync/start incremental` (D16), ואחרי 401 מוצג באנר שמוביל לחיבור טוקן חדש. הנתיבים: `/` (הספרייה, או ה-onboarding בלי טוקן), `/onboarding` ו-`/settings`.) (סטייה: נוספו קבצים כדי שכל קובץ יישאר קטן: ב-`dashboard-ui` – `CompactList`, `RepoDetails` (חלונית הפרטים, שבה `current` חל), `LibraryNav`, `LibraryHead`, `LibraryPane`, `DashboardHeader`, `DashboardScreen`, `DashboardApp` (האפליקציה והנתיבים, במקום `entrypoints/dashboard/routes.tsx`, כדי שה-entrypoint יישאר דק ומכוסה בבדיקות), `grid-layout`, `grid-props`, `repo-parts`, `library-scopes` וההוקים `use-virtual-rows`, `use-grid-navigation`, `use-list-geometry`, `use-hash-state` ו-`use-live-repos`; ב-`corpus` – `use-sync-status`, `use-rate-budget` ו-`sync-status-text`; `github-api/rate-budget.ts`; `shared/time/{relative-time,use-now}.ts` ו-`shared/ui/icons.tsx`. סרגל הפילטרים משתמש ב-select מקוריים (שפה אחת בכל פעם; hash עם כמה שפות מציג את הראשונה) ולא בכפתורי "סינון מהיר" של העיצוב, כי "באיחור" ו"ללא תג" תלויים בשלבים מאוחרים. הכרטיס הפתוח בחלונית הפרטים מסומן ב-`aria-current` בלי צבע ההדגשה, לפי D50 וסקירת P1 (בעיצוב הוא מודגש). תקציב ה-API נקרא מהדף עם הטוקן השמור ולא דרך הודעה לרקע. מסך הדמו של T1.11 והמחרוזות שלו הוסרו.)
- [x] **T2.16** RED→GREEN: `auth/{OnboardingWizard,TokenInstructions}.tsx`, `settings/*` ו-`PrivacyStatement.tsx`. קבלה: ההצהרה "אין שרת, אין analytics" וההסבר "מוסתר, לא סודי" מוצגים. (בוצע 2026-11-03. אשף בשלושה שלבים (ברוכים הבאים, טוקן גישה, סנכרון ראשון), שהשלב הנוכחי בו מודגש כמצב active (D50). `TokenInstructions` מקשר לדף יצירת הטוקן ב-GitHub ומסביר לבחור All repositories ותוקף של 90 יום לכל היותר; טבלת ההרשאות מציגה את ברירת המחדל הזמנית של G4: Starring: Read, All repositories, Metadata: Read ו-Contents: Read, ו-Starring: Read and write ו-Gists כאופציונליות. הבדיקה מריצה `verifyToken` ומציגה את ה-login, קריאת כוכבים וגישה לפרטיים; `canReadPrivate` שלילי מוסבר כ"הטוקן לא יכול לקרוא אותם, או שאין בחשבון כאלה". הטוקן נשמר מוסתר יחד עם הפרופיל, ואז נשלח `sync/start full`. `PrivacyStatement` מציג "אין שרת ואין analytics" ו"מוסתר, לא סודי" בעברית ובאנגלית. `SettingsPage` משנה ערכה, תצוגה ושפה, ומציג את החשבון עם החלפת טוקן וניתוק; הניתוק מוחק את הטוקן ושולח `sync/cancel` (ממצא L6 של סקירת האבטחה).) (סטייה: קבצים נוספים: `auth/{PermissionTable,TokenForm,TokenInvalidBanner}.tsx`, `auth/onboarding-steps.tsx`, `auth/{use-token-check,use-auth-status,stored-client}.ts` ו-`settings/{AccountSection,OptionsApp}.tsx`. `Diagnostics.tsx` של 3.11 לא נבנה בשלב הזה. הצל של מסגרת ה-onboarding בצבע המסגרת גם בערכה הכהה, ולא בצבע ההדגשה כמו בעיצוב, כי ההדגשה שמורה לשלושה מצבים (D50).)
- [x] **T2.17** `tests/e2e/mock-github-server.ts`, build ל-E2E עם `WXT_GITHUB_API_BASE`, ו-`onboarding-sync.spec.ts`. קבלה: תרחיש של טוקן, סנכרון, חיפוש ופילטר עובר ב-Chromium. (בוצע 2026-11-03, לפי ממצא M1 של סקירת האבטחה. מצב build מפורש `e2e`: `pnpm e2e` מריץ `scripts/build-e2e.ts`, שבונה ל-`.output-e2e/chrome-mv3` (מחוץ ל-`.output/`) עם `WXT_GITHUB_API_BASE=http://127.0.0.1:43117`. `wxt.config.ts` קורא את המשתנה עם `loadEnv` וזורק שגיאה בכל build אחר שמגדיר אותו (`scripts/build-mode.ts`); `http-client` משתמש במשתנה רק במצבי e2e, development ו-test; `scripts/build-checks.ts` נכשל על `http://localhost`, `http://127.0.0.1` או `http://[::1]` בקובץ JS של build לשחרור, וה-CSP וה-host permissions של השחרור נשארו נעולים. שרת ה-mock (עם נתונים סינתטיים ב-`tests/e2e/mock-data.ts`) עונה ל-`/user`, `/user/repos`, `/user/starred`, `/rate_limit` ולבדיקות כוכב, עם Link, כותרות rate limit, 401 לכל טוקן אחר ו-CORS מתירני, ולכן לא נדרשה הרשאת host נוספת. `onboarding-sync.spec.ts` מחבר טוקן מזויף דרך האשף, ממתין לסנכרון ברקע, מחפש ומסנן, ובודק שאף בקשה לא יצאה ל-github.com; `dashboard-smoke.spec.ts` עודכן ל-onboarding. כל 6 בדיקות ה-E2E עוברות ב-Chromium headless.) (סטייה: ב-CSP של ה-build ל-E2E שרת ה-mock מחליף את `https://api.github.com` ב-`connect-src` במקום להתווסף לו, כדי שבקשה שגויה ל-GitHub האמיתי תיחסם. `VerifyTokenOptions` לא צומצם (סעיף 5 האופציונלי של M1), כי הבדיקות שלו מעבירות `baseUrl`; build לשחרור מתעלם מהמשתנה בכל מקרה.)
- [x] **T2.19** RED→GREEN: ההגדרות `theme` (`light`, `dark` או `system`; ברירת מחדל `system`, D51) ו-`listMode` (`cards` או `compact`; ברירת מחדל `cards`, D52) ב-`settings/settings-schema.ts`, בחירה במסך ההגדרות, ושמירת המתג של הלוח. קבלה: שינוי ערכה חל מיד על הלוח ועל דף ה-options, בלי טעינה מחדש; ערך לא תקין ב-`storage.local` חוזר לברירת המחדל ונרשם באבחון; מצב התצוגה נשמר בין פתיחות. (בוצע 2026-11-03. `settings.v1` נקרא שדה-שדה דרך Zod: ערך לא תקין חוזר לברירת המחדל ונרשם ב-logger (ה-ring buffer לאבחון, D35) לפי שם השדה בלבד, בלי הערך. שמירת ערכה משוכפלת מיד ל-`localStorage` (`ro.theme`), ו-`theme-boot.js` ב-`<head>` של הלוח ושל דף ה-options קובע `data-theme` לפני הציור הראשון. כל דף מאזין ל-`storage.onChanged`, כך ששינוי ערכה חל מיד על הלוח ועל דף ה-options בלי טעינה מחדש, ומצב התצוגה נשמר בין פתיחות.) (סטייה: `settings.v1` שומר גם את שפת הממשק (D8), כדי שגם היא תישמר. דף ה-options מציג עכשיו את ההגדרות עצמן (`settings/OptionsApp.tsx`) במקום הפניה ללוח, כי השינוי צריך לחול גם עליו. סקריפט ה-boot הוא unlisted script של WXT (`src/entrypoints/theme-boot.ts`), ו-Vite מזהיר בזמן build שהוא לא נארז כמודול; זה מכוון.)
- [x] **T2.20** E2E: `tests/e2e/grid-scroll.spec.ts`: 10,000 ריפוזיטוריז מהשרת המדומה, גלילה מלאה ברשת הכרטיסים וברשימה הצפופה, ומעבר בין המצבים. קבלה: עובר ב-Chromium; אין long task מעל 50ms בזמן הגלילה (ב-CI הסף פי 3); ב-DOM נמצאים רק הפריטים הנראים ועוד buffer. (בוצע 2026-11-03. 10,000 כוכבים מהשרת המדומה, סנכרון מלא דרך האשף, וגלילה מלמעלה עד הסוף, חלון אחד בכל frame, בכרטיסים, ברשימה הצפופה ושוב בכרטיסים. ב-1280x800 יש ב-DOM לכל היותר 30 כרטיסים או 40 שורות, הפריט האחרון מגיע ל-DOM, ואף long task מעל הסף לא נרשם בזמן הגלילה (50ms, או 150ms כש-`CI` מוגדר). הבדיקה רצה כ-57 שניות ב-Chromium headless.)
- [ ] **T2.18** שער: lint, typecheck, כיסוי של לפחות 80, build לשלושת הדפדפנים ו-E2E; code-reviewer ו-security-reviewer; PR. קבלה: ה-PR פתוח – עצירה לסקירה. (2026-11-03: סקירת קוד וסקירת אבטחה בוצעו. קוד: 0 קריטי, 1 גבוה, 7 בינוני ו-10 נמוך; אבטחה: 0 קריטי, 0 גבוה, 2 בינוני ו-7 נמוך. תוקנו: בקוד H1, M1–M7, L1–L5 ו-L7–L10, ובאבטחה M2, L1–L5 ו-L7; לא תוקנו L6 של הקוד, פרמטרים למפתחות השגיאה `{status}` ו-`{time}`, ו-L6 של האבטחה, התנתקות שעוצרת סנכרון רץ, שייך לזרימת ההתנתקות. M1 של האבטחה תוקן ב-T2.17.) (2026-11-03: סקירת UI בוצעה: 0 קריטי, 2 גבוה, 8 בינוני ו-11 נמוך. תוקנו: H1, H2, M1–M8 ו-L1–L11.) (סטייה: מרוחב 1150px חלונית הפרטים היא עמודה דביקה ליד הרשימה, ומתחתיו מגירה מעל הרשימה ולא עמודה כמו בעיצוב, כי בחלון צר היא נעטפה מתחת לכל הרשימה (H1). ערכת הנושא משוכפלת ל-localStorage רק אחרי שמירה מוצלחת, ולא לפני השמירה כמו שכתוב ב-T2.19, כדי ששמירה שנכשלה לא תצבע ערכה שלא נשמרה (L6). ההודעה החיה בסוף סנכרון ניטרלית ("הסנכרון הסתיים"), כי ההתקדמות לא מבדילה בין סיום לעצירה (M4).)

### Phase 3 — תגים, הערות, ייצוא/ייבוא
- [x] **T3.01** ענף `feat/p3-tags-notes-export`. קבלה: הענף קיים. (הערה 2026-11-03: חלק A של P3 נבנה בענף העבודה `wip/p3a`; את הענף `feat/p3-tags-notes-export` יוצר ה-orchestrator בזמן ה-merge.) (בוצע 2026-11-03. הענף נוצר מ-`feat/p2-corpus-sync` בזמן ה-merge של `wip/p3a`.)
- [x] **T3.02** RED→GREEN: Dexie v2 (`tags`, `repoTags`, `notes`, `backups`). קבלה: בדיקת המיגרציה מראה שנתוני v1 נשמרו. (בוצע 2026-11-03. גרסה 2 אחת מכילה את כל הטבלאות של P3: `tags`, `repoTags`, `notes`, `backups`, `links`, `savedRepos` ו-`importBatches`. בדיקת המיגרציה פותחת מסד v1 עם `repos`, `syncState` ו-`meta` ומראה שהנתונים נשמרו. לרשומת `backups` יש כרגע רק `id` ו-`createdAt`, ו-T3.12 מוסיף את קובץ הגיבוי בלי גרסת Dexie חדשה.)
- [x] **T3.03** RED→GREEN: `shared/sync-meta/{device-id,stamp}.ts`. קבלה: החותמות ממשיכות לעלות גם כשהשעון חוזר אחורה. (בוצע 2026-11-03. `updatedAt = max(now, last + 1ms)` עם שעון מוזרק, וגם אחרי ה-`updatedAt` של הרשומה שמוחלפת, כך שעריכה תמיד אחרי הגרסה שהיא מחליפה, גם אחרי הפעלה מחדש. ה-`deviceId` נוצר פעם אחת בטבלה `meta` בתוך טרנזקציה. נוסף `sync-meta.ts` (`createSyncMetaSource`, `liveMeta`, `tombstoneMeta`, `isLive`) שכל ה-stores משתמשים בו.) (2026-11-03, תיקוני סקירה M3, M4 ו-L8: חותמת ידועה שרחוקה יותר מיום אחד קדימה מהשעון (`MAX_STAMP_SKEW_MS`) לא נלקחת בחשבון ונרשמת אזהרה, כמו "סטייה גדולה מוצגת כאזהרה" ב-3.7, וחותמת שאינה ISO תקינה לא נשמרת אף פעם. לכל מכשיר נשמר סימן עליון `meta.lastStamp`, שכל כתיבה קוראת ומקדמת באותה טרנזקציה (`stampedTransaction`; `guardedWrite` פותח טרנזקציה אחת על כל הטבלאות, וה-store מצטרף אליה), כך שהחותמות מונוטוניות לכל מכשיר גם בין הקשרים ואחרי הפעלה מחדש. `getSyncMeta()` נותן מקור אחד לכל הקשר, כמו `getDb()`, וכישלון בטעינת ה-deviceId לא נשמר.)
- [x] **T3.04** RED→GREEN: `tags/tag-normalize.ts`. קבלה: NFC, trim, רווחים ו-lowercase; עברית נשמרת; עד 40 תווים. (בוצע 2026-11-03. גם סימני כיווניות (bidi) ותווי בקרה מוסרים, כדי ששני שמות לא ייראו זהים. האורך נספר ביחידות UTF-16 אחרי הניקוי.) (2026-11-03, תיקוני סקירה M6 ו-L3: הכלל עבר ל-`shared/db/tag-name.ts`, והניקוי מסיר עכשיו את כל תווי `\p{Cf}` חוץ מ-ZWNJ ו-ZWJ, שמשנים מילים בפרסית ובערבית ומחברים רצפי emoji. `tagRecordSchema` אוכף את אותו כלל (שם נקי, עד 40 תווים, ו-`normalized` הוא השם באותיות קטנות), ולכן גם הייבוא ו-Gist sync. תג שנשמר לפני התיקון עם תו שהוסר עכשיו ייכשל בייצוא; v2 לא שוחררה.)
- [x] **T3.05** RED→GREEN: `tags/tag-store.ts`. קבלה: `normalized` ייחודי, tombstone מוחייה בשם זהה, ושינוי שם להתנגשות מחזיר הצעת מיזוג. (בוצע 2026-11-03. נוסף גם `merge`, שמעביר את הריפוזיטוריז לתג היעד ואת תג המקור ל-tombstone. שינוי שם לשם של תג שנמחק מחייה את ה-tombstone בשם החדש וממזג אליו את התג ששמו שונה, כי האינדקס הייחודי כולל tombstones. הצבע נשמר כשם של אחד משמונת הגוונים של D50 (למשל `mint`) ולא כ-hex.)
- [x] **T3.06** RED→GREEN: `tags/repo-tag-store.ts`. קבלה: ההוספה אידמפוטנטית, והסרת תג נשמרת אחרי reload (BGSM #76). (בוצע 2026-11-03. `setTags` כותב גם את ההסרות כ-tombstones, ובדיקת הרגרסיה קוראת מחיבור חדש למסד.)
- [x] **T3.07** RED→GREEN: `notes/note-store.ts`. קבלה: עד 20,000 תווים, וגוף ריק הופך ל-tombstone. (בוצע 2026-11-03. גוף שיש בו רק רווחים נחשב ריק; ה-tombstone נשמר בלי הטקסט; גוף שלא השתנה לא נכתב שוב.)
- [x] **T3.08** RED→GREEN: להרחיב את `search` ואת `filters` (הערות, שמות תגים, untagged, תג any/all). קבלה: מילה מהערה בעברית נמצאת בחיפוש. (בוצע 2026-11-03. סינון התגים לפי `id` ולא לפי שם, כדי ששינוי שם לא ישבור סינון שמור; נוספו `tagFacets` והפרמטרים `tags`, `tagmode` ו-`untagged` ב-hash, אחרי הפרמטרים של P2. 10,000 רשומות עם תגים, הערות, קישורים ושמורים נשארות בתקציב של 50ms.)
- [x] **T3.09** RED→GREEN: `TagPicker.tsx`, `TagManager.tsx`, `TagBadge.tsx`, `NoteEditor.tsx`. קבלה: אפשר לתייג ריפו מהמקלדת בלבד, והשמירה האוטומטית עובדת. (בוצע 2026-11-03. `TagPicker` הוא combobox: ההקלדה מסננת את התגים החיים, החצים עוברים בין האפשרויות, Enter מוסיף את האפשרות המסומנת או את השם שהוקלד (תג קיים באותו שם בכל כתיב, אחרת תג חדש), ו-Escape סוגר את הרשימה בלי לסגור את פאנל הפרטים; כל תג על הריפו הוא כפתור הסרה, והוספה והסרה מוכרזות. הכתיבות רצות בתור והשדה מתרוקן מיד, כך שתג שמוקלד בזמן שהקודם עוד נשמר לא הולך לאיבוד (נמצא ב-E2E). `TagBadge` הוא sticker בצבע התג, ובלי צבע גוון קבוע מתוך שמונת הגוונים לפי ה-id. `TagManager` מציג כל תג חי עם מספר הריפוזיטוריז, שינוי שם (שם של תג חי אחר מציע מיזוג), צבע, ומחיקה בשני שלבים. `NoteEditor` עם `dir="auto"` מחזיק טיוטה משלו, שומר 800ms אחרי השינוי האחרון ומיד ב-blur או בסגירה. התגים וההערה מוצגים גם בכרטיס, ופאנל הפרטים מקבל את התגים, ההערה והקישורים. נתוני המשתמש נקראים חיים ונבנים לאינדקס פעם אחת לכל כתיבה (ובזמן סנכרון לכל היותר פעם ב-1.5 שניות), וכל ה-stores של הדף חולקים `SyncMetaSource` אחד מ-`dashboard-ui/user-stores.ts`.) (סטייה: `TagManager` נמצא בדף ההגדרות, כי בעיצוב אין מקום לניהול תגים. קבצים נוספים: `tags/{TagManagerRow.tsx,tag-picker-options.ts}` ו-`dashboard-ui/{LibraryRoute.tsx,library-services.tsx,user-stores.ts,use-live-user-data.ts}`. רשימת התגים בסרגל הצד כפילטר (בעיצוב) עוד לא נבנתה: פילטר התגים עובד דרך ה-hash, והחיפוש מוצא לפי שם התג.) (הערה 2026-11-03, סקירה L6, המשך ל-P3c: כל שינוי בנתוני המשתמש בונה מחדש את `searchText` של כל 10,000 הריפוזיטוריז, כולל ההערות, ועם שמירה אוטומטית אחרי 800ms והערות ארוכות זה עלול לשלוט בזמן. צריך למדוד את `indexUserData` ו-`buildRepoViews` עם הערות באורך אמיתי, או לבנות מחדש רק את הריפוזיטוריז שהשתנו; גם בדיקת ביצועים עם הערות ארוכות עדיין חסרה.) (2026-11-03, סקירת UI של שלב 3, M8: נמדד ב-`search/user-data-rebuild-perf.test.ts` עם 10,000 ריפוזיטוריז, 3,334 הערות (5.63 מיליון תווים, 100 מהן באורך המרבי של 20,000 תווים), 21,000 תיוגים ו-5,600 קישורים: `indexUserData` כ-7 ms ו-`buildRepoViews` כ-94 ms לכל עדכון, מעל תקציב 50 ms. לכן גם מחוץ לסנכרון נתוני המשתמש נבנים לאינדקס לכל היותר פעם בשנייה (`USER_DATA_READ_INTERVAL_MS` ב-`dashboard-ui/read-rhythm.ts`), וההערה הפתוחה נקראת חיה בנפרד (`notes/use-note-draft.ts`). ה-liveQuery עדיין קורא את חמש הטבלאות אחרי כל כתיבה; בנייה מחדש רק של הריפוזיטוריז שהשתנו נשארת ל-P3c.)
- [x] **T3.10** RED→GREEN: `export-import/export-file-schema.ts` (v1 מלא; T3.21 מעלה אותו ל-v2). קבלה: `schemaVersion` עתידי נדחה. (בוצע 2026-11-03. הקובץ נבדק כולו לפני כל כתיבה: הגודל (עד 32 MB, לפני `JSON.parse`), הפורמט והגרסה (גרסה עתידית נדחית כ-`future-version`), השדות העליונים, כל רשומה מול הסכמה של ה-store שלה, מפתחות כפולים (כולל `normalized` של תג), ותגים על ריפוזיטוריז שהתג שלהם חסר בקובץ. שגיאה מזהה רשומה לפי אוסף, מיקום ומזהה בלבד, ולעולם לא לפי התוכן; `importErrorParams` ממלא את ההודעה. נוספו `import-errors.ts` ו-`export-file-integrity.ts`.) (סטייה: v1 לא נבנה בנפרד, אלא קופל לתוך v2, כי v1 לא שוחרר: הסכמה נבנתה ישר כ-v2, והמיגרציה בייבוא מעלה קובץ v1 ל-v2 עם `links`, `savedRepos` ו-`importBatches` ריקים. `followUps`, `folders` ו-`folderItems` נשארים מערכים ריקים, וקובץ שיש בו פריט באחד מהם נדחה כ-`unsupported-content` עד ש-P4 ו-P5 יוסיפו את הרשומות האלה; גם ההמרה של `parentId` חסר ל-`null` תיכנס אז. `repoRefs[].nodeId` יכול להיות `null`, כמו `Repo.nodeId`, לפי ברירת המחדל הזמנית של G6.) (2026-11-03, תיקוני סקירה M3 ו-M5: לכל אוסף יש תקרה (`MAX_FILE_RECORDS`: תגים 5,000, תיוגים 200,000, הערות, שמורים ו-`repoRefs` 50,000, קישורים 100,000, ייבואים מדפי בעלים 1,000), שנבדקת לפני שקוראים רשומה, בשגיאה `too-many`, ובדיקת הרשומות עוצרת בכישלון הראשון. ייבוא דוחה קובץ עם `updatedAt`, `deletedAt`, `createdAt`, `savedAt`, `undoneAt` או `exportedAt` של יותר מיום אחד אחרי זמן הייבוא, בשגיאה `future-stamp`; גיבוי שמור נבדק בלי המגבלה הזו. ה-UI בודק את `File.size` ב-`importFileSizeError` לפני `file.text()`.)
- [x] **T3.11** RED→GREEN: `export-import/export.ts`. קבלה: בקובץ אין טוקן ואין הגדרות, והסדר דטרמיניסטי. (בוצע 2026-11-03. הייצוא קורא את שש טבלאות נתוני המשתמש בטרנזקציה אחת, כולל tombstones: הייבוא משחזר אותם בדיוק, ו-Gist sync יצטרך אותם. כל רשומה עוברת שוב את הסכמה שלה, מה ששם את השדות בסדר הסכמה, וכל אוסף ממוין לפי המפתח שלו בסדר שלא תלוי ב-locale, כך שאותם נתונים נותנים תמיד אותו טקסט. נכנסים רק נתוני המשתמש ו-`repoRefs` (id, node id ושם מלא, מ-`repos` או מהרשומה השמורה); הטוקן, ההגדרות ושאר ה-metadata של GitHub לא. נוספו `serializeExportFile` (JSON עם הזחה ושורה חדשה בסוף) ו-`exportFileName` (`repo-organizer-export-YYYY-MM-DD.json`). את `backup.lastExportAt` רושם ה-UI של T3.13 אחרי ההורדה.) (2026-11-03, תיקון סקירה L4: `exceedsImportLimit` אומר מתי קובץ ייצוא גדול ממה שייבוא קורא, וה-UI מציג אז את `export.tooLargeForImport`.)
- [x] **T3.12** RED→GREEN: `export-import/{backup-store,import-preview,import}.ts`. קבלה: round-trip לשוויון עמוק, קובץ פגום לא משנה כלום, ו-undo של ייבוא משחזר את הגיבוי. (בוצע 2026-11-03. ייבוא רץ בטרנזקציה אחת של Dexie: קודם גיבוי של נתוני המשתמש כקובץ ייצוא שלם (שלושת האחרונים נשמרים, `backup-store.ts`), ואז התוכנית של `import-preview.ts`, כך שהספירות בתצוגה המקדימה הן מה שהייבוא עושה. merge: last-write-wins לכל רשומה לפי `(updatedAt, deviceId)`, ותג עם שם של תג מקומי מתמזג לתוכו עם הריפוזיטוריז שלו, בלי לשבור את האינדקס הייחודי; replace: הקובץ הופך לנתוני המשתמש. הרשומות שומרות את החותמות של הקובץ. כשל באמצע מגלגל אחורה גם את הגיבוי, וקובץ פגום, גדול מדי או עתידי נדחה עוד לפני הטרנזקציה. undo בודק שוב את הקובץ השמור ומשחזר אותו כ-replace; שינויים שנעשו אחרי הייבוא הולכים לאיבוד, וה-UI צריך לומר את זה. נוספו `import-merge.ts` ו-`user-data-snapshot.ts`.) (2026-11-03, תיקוני סקירה H1, M1, M2 ו-L7: ייבוא ו-undo מסמנים `gone` שורה ב-`repos` שנשארה בלי מקור ובלי שמירה. merge מכריע תגים לפי id קודם, ורק אחר כך לפי שם, ל-id שאין במכשיר, ותג שנמחק לא מוחק תג חי עם id אחר; כששני תגים נשארים עם שם אחד, ה-id הקטן נשאר; התיוגים החיים של תג שהפך ל-tombstone הופכים גם הם ל-tombstones. קישורים עם אותו URL אצל אותו בעלים: ה-id הקטן נשאר והשני מסתיים. הרשומות שכלל מיזוג שינה מקבלות חותמת של המכשיר, והספירות בתצוגה המקדימה, כולל `mergedTags` ו-`duplicateLinks`, הן מה שנכתב. `summaries()` של הגיבויים קורא את המטא-דאטה בלי הקבצים.) (סטייה, סקירה M1: תג שמפסיד בהתנגשות שם נמחק פיזית יחד עם התיוגים שלו, אחרי שהתיוגים החיים עברו לתג שנשאר, ולא הופך ל-tombstone כמו ב-3.7, כי האינדקס `&normalized` כולל tombstones ולא מאפשר שני תגים באותו שם. P8 יצטרך להכריע באותו אופן.) (2026-11-03, סקירה L5, המשך ל-P8: replace ו-undo מוחקים רשומות פיזית ומשחזרים חותמות ישנות, ומיזוג הערות מוותר על הטקסט המפסיד, שנשמר רק בגיבוי. עם Gist sync צריך לכתוב tombstones עם חותמות טריות במקום מחיקה, להחתים מחדש רשומות משוחזרות ולשמור טקסט מפסיד ב-`noteConflicts`.)
- [x] **T3.13** RED→GREEN: `ExportImportPanel.tsx` ובאנר ה-14 יום. קבלה: הבאנר מוצג לפי `backup.lastExportAt`. (בוצע 2026-11-03. הפאנל בדף ההגדרות: הייצוא מוריד את קובץ ה-JSON הדטרמיניסטי ואז רושם את `backup.lastExportAt` ב-`storage.local` (נקרא דרך Zod; ערך פגום נחשב כאין ייצוא ונרשם ביומן לפי המפתח בלבד), והפאנל מציג מתי היה הייצוא האחרון. הייבוא בודק את הגודל לפני הקריאה, מציג תצוגה מקדימה של merge או replace לכל אוסף (עם מחיקות כשיש), מייבא באישור ומציע undo עם אזהרה. כל סירוב מוצג דרך `importErrorParams` בלי רשימת קודים, כך שגם קוד חדש מקבל הודעה. ייצוא שגדול ממגבלת הייבוא מציג אזהרה. הבאנר בספרייה מוצג כשיש נתוני משתמש חיים ו-`backup.lastExportAt` חסר או בן 14 יום ומעלה, עם "ייצוא עכשיו" וקישור לפאנל, והוא נעלם בכל הדפים אחרי ייצוא.) (סטייה: בלי נתוני משתמש הבאנר לא מוצג, כי אין מה לאבד. אין כפתור "ייצוא JSON" בכותרת כמו בעיצוב: הייצוא בפאנל ובבאנר. בדיקות הגודל בקובץ אחד, `export-import/import-limits.ts`, כדי שיעברו לפונקציות של תיקוני הלוגיקה של P3 בשורה אחת. קבצים נוספים: `export-import/{ImportSection.tsx,ExportReminder.tsx,last-export.ts,use-export.ts,use-import.ts,use-last-export.ts,import-limits.ts}`.)
- [x] **T3.14** E2E: `tests/e2e/tags-notes-export.spec.ts`. קבלה: עובר ב-Chromium. (בוצע 2026-11-03. מול שרת ה-mock: תיוג מהמקלדת באנגלית ובעברית, הערה שנשמרת לבד, חיפוש לפי ההערה ולפי התג, באנר הייצוא, ייצוא שמכיל את התגים וההערה ולא את הטוקן, ייבוא replace שמחזיר תג שנמחק, ו-undo שמסיר אותו שוב. עובר ב-Chromium. השלבים המשותפים של הייצוא והייבוא ב-`tests/e2e/backup.ts`.)
- [x] **T3.16** RED→GREEN: `links/link-schema.ts` (Zod: trim, `https://` כשאין scheme, parse עם `URL`, רק `http:` או `https:`, בלי שם משתמש וסיסמה, URL עד 2,048 תווים, כותרת עד 200 תווים, וכותרת ריקה הופכת ל-hostname) ו-`links/link-kind.ts` (סוג לפי hostname בלבד, D38). קבלה: `javascript:`, `data:`, `file:`, `chrome:`, `blob:` ו-`about:` נדחים, גם באותיות גדולות ועם רווחים בהתחלה; `example.com/x` הופך ל-`https://example.com/x`; כל סוגי FR-17 מזוהים מטבלת hostnames, וכל השאר "אתר"; msw שמכשיל כל בקשה מראה שאין קריאות רשת. (בוצע 2026-11-03. גם `mailto:` ו-`chrome-extension:` נדחים, ו-`host:port` (למשל `localhost:3000`) נחשב בלי scheme ומקבל `https://`. הסוגים: Drive (`drive.google.com`, `docs.google.com`), Claude, ChatGPT (`chatgpt.com`, `chat.openai.com`), Gemini, Perplexity, GitHub, Notion (`notion.so`, `notion.site`), וידאו (YouTube, Vimeo, Loom) ו"אתר".)
- [x] **T3.17** RED→GREEN: הטבלה `links` ב-Dexie v2 (אינדקסים `repoId`, `folderId`, `updatedAt`; v2 עוד לא שוחררה, ולכן אין גרסה חדשה) ו-`links/{link-order,link-store}.ts`. קבלה: בדיקת המיגרציה מ-v1 עוברת עם הטבלה החדשה; הקישור ה-51 של בעלים נדחה בשגיאה עם סוג מוגדר; URL כפול אצל אותו בעלים נדחה; הסרה הופכת ל-tombstone; הזזה כותבת רשומה אחת בלבד; קלטים מוקפאים לא משתנים; ריפו `gone` עם קישורים לא נמחק בניקוי של 30 יום. (בוצע 2026-11-03. הזזה כותבת רשומה אחת עם `position` באמצע בין השכנים; כשהמרווח קטן מ-1e-6 הסדר של הבעלים ממוספר מחדש בצעדים של 1024. בעלים מסוג תיקייה כבר נתמך ב-store, וה-UI שלו ב-P4. בדיקת הניקוי של 30 יום עם קישורים נמצאת ב-`corpus/reconcile-saved.test.ts`.)
- [x] **T3.18** RED→GREEN: `links/LinksSection.tsx` בפאנל הפרטים של הריפו: הוספה (URL וכותרת אופציונלית), עריכת כותרת, הסרה, הזזה למעלה ולמטה, אייקון סוג שמתעדכן תוך כדי הקלדה, והודעות ולידציה. קבלה: הכול עובד מהמקלדת בלבד; URL אסור מציג שגיאה ולא נשמר; כל קישור הוא `<a target="_blank" rel="noopener noreferrer">`; הכותרת עם `dir="auto"`, ובדיקות RTL ו-LTR עוברות. (בוצע 2026-11-03. הקישורים חיים ובסדר התצוגה; כל קישור עם אייקון הסוג (מה-hostname בלבד), הכותרת ב-`dir="auto"` וה-host ב-bdi, ואחריו כפתורים לעריכת הכותרת (Enter שומר, Escape מבטל בלי לסגור את הפאנל), להזזה למעלה ולמטה (מושבתים בקצוות) ולהסרה. הטופס מציג את הסוג תוך כדי הקלדה, ואת שגיאת ה-store (scheme אסור, שם משתמש וסיסמה, כפילות, תקרה) עם `aria-invalid`, ושום דבר לא נשמר.) (סטייה: האייקונים של הסוגים על גווני ה-sticker: Drive כחול, צ'אטים לילך, GitHub צהוב (בעיצוב אפור, שאינו בפלטה), Notion סחלב, וידאו ורוד ואתר מנטה. קבצים נוספים: `links/{LinkItem,LinkForm,LinkKindIcon}.tsx` ו-`links/{use-live-links,link-messages}.ts`; ב-`theme.css` נוסף `border-danger` לשדה שערכו נדחה.)
- [x] **T3.19** RED→GREEN: `linkCount` ב-`search/repo-view.ts`, ו-`links/LinkCountChip.tsx` ב-`RepoCard.tsx` וב-`RepoRow.tsx`. קבלה: ה-chip מוצג רק כשיש קישורים פעילים, בכרטיס ובשורה, ומופיע בכל תצוגה של הלוח; תקציב 10,000 הרשומות נשמר. (חלקית 2026-11-03: `linkCount` ב-`search/repo-view.ts` בוצע, וקישורי תיקייה לא נספרים בו; `LinkCountChip.tsx` בכרטיס ובשורה ממתין לחלק ה-UI של P3.) (בוצע 2026-11-03. `LinkCountChip` בשורה התחתונה של הכרטיס ("2 קישורים") ובשורה הצפופה (המספר, עם הטקסט המלא לקורא מסך), רק כשיש קישורים חיים. ה-views נבנים מחדש רק אחרי כתיבה, כך שתקציב החיפוש לא השתנה.)
- [x] **T3.20** RED→GREEN: חיפוש בכותרות וב-hosts של הקישורים (`search/{repo-view,search}.ts`). קבלה: "drive" מוצא ריפו שההתאמה היחידה שלו היא קישור ל-`drive.google.com`; כותרת בעברית נמצאת; ה-path וה-query של ה-URL לא נכנסים לחיפוש; 50ms ל-10,000 רשומות נשמר. (בוצע 2026-11-03. ה-host נלקח מ-`URL.hostname` בזמן בניית ה-`RepoView`, ולכן ה-path וה-query לא נכנסים ל-`searchText`.)
- [x] **T3.21** RED→GREEN: `ExportFile` v2 עם `links` ב-`export-import/{export-file-schema,export,import}.ts`, ומיגרציה בייבוא מ-v1. קבלה: round-trip של v2 לשוויון עמוק, כולל קישורים; קובץ v1 מיובא עם `links: []`; `schemaVersion: 3` נדחה; קישור עם scheme אסור בקובץ דוחה את כל הייבוא בלי לשנות נתונים, עם הודעה שמזהה את הרשומה. (בוצע 2026-11-03, יחד עם T3.10–T3.12: הסכמה, הייצוא והייבוא נבנו ישר כ-v2, כולל `savedRepos` ו-`importBatches` של T3.23. round-trip של v2 לתוך מסד ריק חוזר לשוויון עמוק, כולל קישורים ו-tombstones; קובץ v1 מיובא עם `links: []`; `schemaVersion: 3` נדחה; קישור עם scheme אסור, או עם שם משתמש וסיסמה, בכל מקום בקובץ דוחה את כל הייבוא לפני כל כתיבה, וההודעה מזהה את הקישור לפי מיקום ומזהה, בלי ה-URL. הקישורים נבדקים לפני שאר הרשומות, כך שקישור אסור תמיד מדווח.) (2026-11-03, תיקוני סקירה M2 ו-M6: קובץ עם URL כפול בין הקישורים החיים של בעלים אחד, או עם יותר מ-50 קישורים חיים לבעלים, נדחה (`duplicate-record`, `too-many-links`); מיזוג עדיין יכול לעבור את ה-50 (3.7). כותרת קישור מנוקה מתווי בקרה ומתווי bidi בכל מסלול, גם ברשומה מקובץ.) (סטייה, סקירת קוד של שלב 4, M5: קובץ עם יותר מ-50 קישורים חיים לבעלים אחד כבר לא נדחה, ותיקון M2 נשאר רק לכפילות URL אצל אותו בעלים. מיזוג יכול לעבור את ה-50 (3.7), ולכן גם הייצוא של המשתמש עצמו, הייבוא שלו לפרופיל חדש וה-undo של הייבוא הבא חייבים לקבל נתונים כאלה; התצוגה המקדימה אומרת כמה ריפוזיטוריז ותיקיות יעברו את ה-50 (`crowdedLinkOwners`), והוספה מקומית שם עדיין נחסמת. לכן גם גיבוי שמור לא צריך דגל `trusted` נפרד לתקרה. הקוד `too-many-links` וההודעה שלו הוסרו.)
- [x] **T3.22** E2E: `tests/e2e/links.spec.ts`: הוספת קישור לריפו, עריכת כותרת, הזזה, הסרה, חיפוש לפי host, וייצוא ואחריו ייבוא. קבלה: עובר ב-Chromium. (בוצע 2026-11-03. מול שרת ה-mock: URL עם scheme אסור נדחה ולא נשמר, הוספה עם זיהוי הסוג תוך כדי הקלדה, עריכת כותרת, הזזה, הסרה, מונה בכרטיס, חיפוש לפי host, וייצוא ואחריו ייבוא replace שמחזיר קישור שהוסר בינתיים. עובר ב-Chromium.)
- [x] **T3.23** RED→GREEN: מודל המקור השמור (FR-19): `saved/saved-store.ts` (`SavedRepo`), הטבלאות `savedRepos` ו-`importBatches` ב-Dexie v2 (שעוד לא שוחררה), `sources.saved` ו-`savedAt` ב-`search/repo-view.ts`, `savedRepos` ו-`importBatches` ב-`ExportFile` v2, ו-reconcile שלא מסמן ריפו שמור כ-`gone`. קבלה: בדיקת המיגרציה מ-v1 עוברת; השמירה אידמפוטנטית, וריפו שכבר בכוכב או בבעלות לא נשמר; ריפו שמור שחסר ברשימות הכוכבים והבעלות נשאר פעיל; round-trip של v2 כולל שמורים, וקובץ v1 מיובא עם מערכים ריקים; ריפו שמור עם נתוני משתמש לא נמחק בניקוי של 30 יום. (בוצע 2026-11-03. `savedRepos` ו-`importBatches` ב-`ExportFile` v2 נבנים עם T3.10 ו-T3.21, כי ה-export-import לא בתכולת החלק הזה; הסכמות `savedRepoRecordSchema` ו-`importBatchRecordSchema` מוכנות ב-`shared/db/user-schema.ts`. ה-reconcile ובדיקת נתוני המשתמש (`UserDataProbe`: תגים, הערה, קישורים ושמירה פעילים) קוראים מהמסד כברירת מחדל, ולכן ה-scheduler וה-background לא דורשים חיבור.) (סטייה: `SavedRepo.nodeId` יכול להיות `null`, כמו `Repo.nodeId`, לפי ברירת המחדל הזמנית של G6; הרענון ב-T3.24 משתמש אז ב-`fullName`.) (2026-11-03, ב-merge עם תיקוני הסקירה של P2: ה-probes רצים בתוך טרנזקציות ה-rw של התוכנית ושל ה-purge, וברירת המחדל של `userTables` היא טבלאות נתוני המשתמש של P3 (`userDataTables`). בכל מסלול של מדיניות שתי ההחמצות – בדיקת כוכב שהחזירה 404, החמצה שנייה בלי בדיקה וריצה לא נקייה – ריפו שמור מאבד את המקור, אבל נשאר פעיל ולא מסומן `gone`.) (2026-11-03, תיקון סקירה H1: `remove` של שמירה מסמן `gone` עם `goneAt` את שורת ה-`repos` כשלא נשאר לה מקור (FR-02: נתוני המשתמש נשמרים, והניקוי של 30 יום חל), והאפשרות `{ starred: true }` ל-T3.25 נותנת לשורה את מקור הכוכב באותה טרנזקציה במקום זה. `purgeGoneRepos` מסמן `gone` כל שורה פעילה בלי כוכב, בלי בעלות ובלי `SavedRepo` חי, למשל אחרי replace, undo או Gist sync.)
- [x] **T3.24** RED→GREEN: `github-api/graphql-client.ts` ו-`saved/saved-refresh.ts`: רענון ה-metadata של השמורים ב-`nodes(ids:)`, עד 100 לבקשה, יחד עם ה-reconcile המלא. קבלה: 250 שמורים = 3 בקשות; Zod על כל תשובה; רק `null` לריפו מסוים מסמן `gone` עם `goneAt`, ונתוני המשתמש נשמרים; שגיאת רשת, rate limit או HTTP 200 עם `errors` כללי לא משנים כלום; כשאין `nodeId` (G6) – aliases של `repository(owner:, name:)` [הנחה — לאימות: A41]. (בוצע 2026-11-03. `graphql-client.ts` הוא POST נפרד ל-`/graphql` עם כלל ה-base URL והכותרות של לקוח ה-REST, `redirect: 'error'`, `credentials: 'omit'`, `cache: 'no-store'`, timeout של 30 שניות ותקרה של 5 MB לתשובה; Zod על המעטפת ועל `data`, `RATE_LIMITED` הוא rate limit, ונוספה `GitHubGraphQLError` ב-`errors.ts`. `github-api/repo-nodes-api.ts` שולח `nodes(ids:)` או aliases של `repository(owner:, name:)` שהבעלים והשם עוברים בהם כמשתנים, עד 100 לבקשה, ובודק כל node לבד. `refreshSavedRepos` שולח את כל הבקשות, אחת אחרי השנייה, לפני שהוא כותב משהו, ואז כותב בטרנזקציה אחת: metadata טרי (והריפו חוזר לפעיל), או `gone` עם ה-`goneAt` הראשון. ריפו שמור שגם בכוכב או בבעלות נשאר לסנכרון ה-REST; node של ריפו אחר או בצורה לא תקינה, וריפו שהשמירה שלו בוטלה בינתיים, מדולגים. GitHub מחזיר לפריט שנמחק או שאין אליו גישה `null` יחד עם שגיאה מסוג `NOT_FOUND` או `FORBIDDEN` שה-`path` שלה הוא הפריט (`["nodes", i]` או `["rN"]`): הצירוף הזה הוא התשובה לפריט ומסמן `gone`, וכל שגיאה אחרת היא "errors כללי" שמכשילה את הבקשה בלי שינוי. החיבור ל-reconcile המלא נעשה בידי ה-orchestrator בזמן ה-merge, כי `corpus-sync.ts` ו-`sync-scheduler.ts` משתנים במקביל בתיקוני P2.) (2026-11-03: הרענון מחובר. `drainAndPurge` ב-`corpus/corpus-sync.ts` קורא ל-`refreshSavedRepos` אחרי ה-reconcile וה-purge, רק כשכל המקורות של הקריאה השלימו ריצה מלאה בלי פריטים שדולגו (`clean`); גם resume שמשלים ריצה קטועה נחשב, וסנכרון אינקרמנטלי לא. רענון שנכשל נרשם בלוג, לא משנה כלום ומשאיר את הסנכרון `completed`, והסנכרון המלא הבא מנסה שוב. ה-scheduler בונה את לקוח ה-GraphQL מהטוקן השמור, על ה-base של לקוח ה-REST (`corpus/sync-clients.ts`), כך ששניהם עוברים דרך ה-resolver הבטוח של M1. לקוח ה-GraphQL קיבל גם את שאר ההקשחות של ה-REST: `configuredApiBase()` כברירת מחדל, זמן reset של שעה לכל היותר, גוף שגיאה מעל התקרה לא נקרא, ו-`REPO_FIELD_CAPS` עם `githubHtmlUrlSchema` בכל node.) (2026-11-03, תיקון סקירה L1: האות של הריצה מגיע לכל בקשה של הרענון, וריצה שנעצרה לא שולחת בקשה נוספת ולא כותבת.) (סטייה, סקירה L2: כשיותר ממחצית מתוך יותר מ-20 שמורים חוזרים `null`, אף אחד לא מסומן `gone` ונרשמת אזהרה, כי זה נראה כמו תקלה ב-GitHub, חסימת SSO או IP, או טוקן של חשבון אחר; הרענון הבא מנסה שוב.)
- [x] **T3.25** RED→GREEN: `saved/SavedBadge.tsx` (סימנייה בכרטיס ובשורה), פילטר המקור "שמורים בתוסף" והמונים שלו, ו-`saved/StarAction.tsx` בפאנל הפרטים: "סימון בכוכב ב-GitHub" לריפו שמור (`PUT` ב-`starred-api.ts`) ו"שמירה בתוסף" לריפו `gone`. קבלה: סימון בכוכב מעביר את הריפו ל"בכוכב" ואת ה-`SavedRepo` ל-tombstone; בלי Starring write הפעולה מושבתת, עם הסבר בשורה אחת והפניה לשלב ההרשאות; ריפו `gone` שנשמר חוזר לפעיל אחרי הרענון אם הוא קיים; כל המונים והפילטרים כוללים את המקור החדש. (בוצע 2026-11-03. הסימנייה ב-`SourceIcons`, כלומר בכרטיס, בשורה ובפאנל; התצוגה "שמורים בתוסף" בסרגל הצד אחרי "סומנו בכוכב", עם מונה של השמורים הפעילים. `starRepo` שולח `PUT /user/starred/{owner}/{repo}` ומקבל 204; אחריו השמירה מסתיימת במקום אחד, `endSaveAfterStar` ב-`saved/star-repo.ts`: קודם השורה מקבלת את הכוכב, ואז ה-`SavedRepo` הופך ל-tombstone, כך שלשורה אין רגע בלי מקור. סירוב של GitHub משאיר את השמירה ומציג את הסטטוס. בלי `canWriteStars` הכפתור מושבת, עם שורה אחת וקישור לשלב הטוקן. ריפו `gone` נשמר בבדיקת alias אחת, שכותבת את השורה הטרייה כפעילה, כלומר "הרענון" קורה מיד. E2E: `tests/e2e/saved.spec.ts`.) (סטייה: ב-`http-client.ts` נוספה אפשרות `method` (ברירת מחדל GET, ו-PUT רק לכתיבה שעונה בסטטוס), כי בלקוח לא הייתה דרך לשלוח PUT; זה שינוי קטן ומוסף בקובץ API. בטוקן fine-grained `canWriteStars` הוא `false` לפי ברירת המחדל הזמנית של G4, ולכן הכפתור מושבת גם כשיש לטוקן Starring write, עד ש-G4 יוכרע.)
- [x] **T3.26** RED→GREEN: `saved/AddRepoByName.tsx` בלוח: שמירה לפי `owner/name` או URL של ריפו ב-GitHub. קבלה: קלט שאינו ריפו ב-github.com נדחה ב-Zod; ריפו קיים נשמר עם ה-metadata שלו (שאילתת alias אחת); ריפו שלא קיים מציג שגיאה ולא נשמר; ריפו שכבר בקורפוס מסומן ולא נוסף שוב. (בוצע 2026-11-03. טופס קטן בסרגל הצד של הספרייה. `saved/repo-name-input.ts` (Zod) קורא `owner/name` או קישור לכל דף של הריפו ב-github.com, ודוחה לפני כל בקשה host אחר (גם דומה כמו `github.com.example.com`), scheme אחר, פרטי משתמש, פורט ושמות לא חוקיים. `saved/save-by-name.ts`: ריפו שכבר בספרייה (פעיל, ובכוכב, בבעלות או שמור) מוצג עם "הצגה" ולא נשאל עליו GitHub; אחרת שאילתת alias אחת, ריפו שלא קיים מציג שגיאה ולא נשמר, וריפו קיים נשמר ואז נכתבת השורה שלו עם ה-metadata.)
- [ ] **T3.15** שער ו-PR (MVP אישי). קבלה: ה-PR פתוח – עצירה לסקירה. (2026-11-03: סקירת קוד ללוגיקה של שלב 3 בוצעה: 0 קריטי, 1 גבוה, 6 בינוני ו-9 נמוך. תוקנו: H1, M1, M2, M3, M4, M5, M6, L1, L2, L3, L4, L7, L8 ו-L9 (חוץ מבדיקת ביצועים עם הערות ארוכות, שנרשמה עם L6); L5 ו-L6 נרשמו כהמשך ל-P8 ול-P3c בשורות של T3.12 ו-T3.09.) (2026-11-03: סקירת UI של שלב 3 בוצעה: 0 קריטי, 1 גבוה, 8 בינוני ו-11 נמוך. תוקנו: H1, M1, M2, M3, M4, M5, M6, M7, M8 (המדידה בשורה של T3.09), L1, L3, L4, L5, L6, L7, L8, L9, L10 ו-L11 (E2E של קישורים מהמקלדת בלבד, `tests/e2e/links-keyboard.spec.ts`); L2 תועד כמגבלה ב-`export-import/use-export.ts`: הורדה דרך לחיצה על קישור לא מגלה חלון שמירה שבוטל או הורדה שנחסמה, ולכן זמן הייצוא נשמר כשההורדה נמסרת לדפדפן, ולדעת יותר דורש את ההרשאה downloads או `showSaveFilePicker`.) (סטייה: עורך ההערה במצב נקי מאמץ כל רשומה עם חותמת אחרת משלו, גם ישנה יותר, ולא רק חדשה יותר כמו בהצעת הסקירה, כי ייבוא בהחלפה וביטול ייבוא כותבים את החותמות מהקובץ; בזמן שמירה שעוד לא הסתיימה רק חותמת חדשה יותר נלקחת, כי קריאה ישנה עלולה להקדים את השמירה. הכרטיס מציג עד שלושה תגים ואחריהם +N, כדי שההערה תישאר בגובה הקבוע.)

### Phase 4 — תיקיות + "לא מסווג"
- [x] **T4.01** ענף `feat/p4-folders-unsorted`. קבלה: הענף קיים. (סטייה: חלק A של השלב רץ במקביל ב-worktree נפרד, בענף `wip/p4a`; המתאם יוצר את `feat/p4-folders-unsorted` בזמן המיזוג.) (בוצע 2026-11-03. הענף נוצר מ-`feat/p3-tags-notes-export` הסופי, ו-`wip/p4a` מוזג אליו ב-merge commit. בפתרון הקונפליקטים נשמר המבנה של תיקוני הסקירה של P3: שרשרת הבדיקות של הקובץ היא כפילויות, תג חסר, תיקייה חסרה, כללי הקישורים (M2), העץ, ואז חתימות מהעתיד (M3); מיזוג תגים ב-`planTagMerge` (M1); `planLinkMerge` רץ על הקישורים של `planFolderMerge`, אחרי שקישורי התיקיות עברו לתיקייה המקומית שאוחדה; והייבוא כותב את התיקיות שתוקנו אחרי הרשומות שכלל מיזוג שינה, באותה `stampedTransaction` (M4). `unifyTags` עבר ל-`import-tags.ts`, וכך נסגר מעגל imports.) (2026-11-03: הענף הסופי של תיקוני ה-UI של P3, `feat/p3-tags-notes-export`, מוזג לענף ב-merge commit. בפתרון הקונפליקטים: `useLiveLinks` מקבל בעלים, ריפו או תיקייה (P4), ומחזיר `{ links, failed }` (P3); `LinkForm` מוסיף קישור אחד בכל פעם (P3) לכל בעלים (P4); `LinksSection` שומר על הפוקוס בהזזה ובהסרה (P3) ומציג את הכותרת של קישורי תיקייה (P4); בבדיקות של `use-live-user-data` נשמרו שתי הבדיקות החדשות; שני הבלוקים של ה-i18n נשמרו, בלי מפתח משותף. הקריאה של נתוני המשתמש שומרת את הקצב של P3 (לכל היותר פעם בשנייה מחוץ לסנכרון) ואת מצב `failed`, וקוראת באותה טרנזקציה גם את הטבלאות של P4.)
- [x] **T4.02** RED→GREEN: Dexie v3 (`folders`, `folderItems`, `listsSnapshot`). קבלה: בדיקת המיגרציה מראה שנתוני v2 נשמרו. (בוצע 2026-11-03.)
- [x] **T4.03** RED→GREEN: `folders/folder-store.ts`. קבלה: CRUD, סדר ו-tombstones. (בוצע 2026-11-03.)
- [x] **T4.04** RED→GREEN: `folders/folder-item-store.ts`. קבלה: ריפו יכול להיות בכמה תיקיות, וההוספה אידמפוטנטית. (בוצע 2026-11-03.)
- [x] **T4.05** RED→GREEN: `folders/unsorted.ts`. קבלה: נכלל כל ריפו active בלי תגים ובלי תיקיות, מכל המקורות (כולל שמורים בתוסף), ו-`gone` לא נכלל. (בוצע 2026-11-03.) (סטייה: גם שורה active שאף מקור כבר לא מחזיק – לא כוכב, לא בעלות ולא שמור בתוסף – לא נכללת, כי היא לא "מכל המקורות". `folders/folder-probe.ts` – ריפוזיטוריז עם חברות חיה בתיקייה חיה, קורא את `folderItems` ו-`folders` – מחובר ל-`corpus/user-data-probe` ולטרנזקציית הניקוי בזמן המיזוג.) (2026-11-03, במיזוג: `createUserDataProbe` שואל גם את `reposInLiveFolders`, ו-`userDataTables` של `corpus/` כולל את `folderItems` ו-`folders`, כך שה-probe רץ בתוך טרנזקציות ה-reconcile וה-purge. רק חברות חיה בתיקייה חיה שומרת ריפו `gone` בניקוי של 30 יום; חברות שהסתיימה או תיקייה שנמחקה לא שומרות.)
- [x] **T4.06** RED→GREEN: פילטרים `folder` ו-`unsorted`, וחיפוש בתוך תיקייה. קבלה: הבדיקות עוברות. (בוצע 2026-11-03.)
- [x] **T4.07** RED→GREEN: `FolderSidebar.tsx` ו-`FolderView.tsx`. קבלה: המונים נכונים, והנתיב `#/folders/:id` עובד. (בוצע 2026-11-03.) (סטייה: תצוגת "לא מסווג" היא הספרייה עם הפילטר `unsorted=1`, תחת "תצוגות" בסרגל הצד, עם כפתור "התחלת טריאז׳" בכותרת; תור הטריאז׳ בנתיב `#/unsorted`, כי ה-PRD לא קבע נתיב. בנתיב `#/folders/:id` פילטר התיקייה נוסף לשאילתה של ה-hash ולא נכתב בה, כך ש"ניקוי" משאיר את התיקייה. העץ נבנה פעם אחת באינדקס של נתוני המשתמש (`RepoUserData.folderTree`) ומגיע לסרגל, לתצוגה, לבוררים ולכרטיסים ב-context אחד. כמו ב-Main.dc.html, בסרגל ובפס העליון של הכרטיס מוצג מספר מיון (call number) של התיקייה, "1.2", והכרטיס מציג את התיקייה הראשונה ו-"+N".) (2026-11-03, במיזוג עם תיקוני ה-UI של P3: כשקריאת נתוני המשתמש נכשלת, `FolderInfo.failed` מגיע מ-`usePageFolders`, והנתיב `#/folders/:id` של תיקייה שאינה בעץ מציג את השגיאה עם הדרך חזרה, במקום "טוען" בלי סוף או "התיקייה כבר לא קיימת"; ההודעה `errors.userData.read` מזכירה עכשיו גם את התיקיות, שנקראות באותה קריאה. הכרטיס מציג את התיקייה בפס העליון ועד שלושה תגים ו-"+N" בגוף, באותו גובה קבוע.) (הערה 2026-11-03, המשך: כשהקריאה נכשלת, סרגל הצד עדיין מציג "אין עדיין תיקיות", אבל הבאנר של השגיאה מעל הרשימה מזכיר את התיקיות.) (2026-11-03, תיקוני סקירת קוד של שלב 4, L3, L6 ו-L7: המונה של "לא מסווג" בסרגל הצד לא מוצג לפני הקריאה הראשונה של נתוני המשתמש ואחרי קריאה שנכשלה; תצוגת "לא מסווג" נפתחת בלי פילטרים אחרים ובלי טקסט חיפוש, ושומרת רק את המיון, כך שהמספר שלה הוא המספר בסרגל ובתור; מעבר לתיקייה אחרת תחת אותה שאילתה מאפס את הרשת ומכריז על מספר התוצאות.)
- [x] **T4.08** RED→GREEN: `triage-keys.ts` ו-`UnsortedQueue.tsx`. קבלה: טריאז' של 10 ריפוזיטוריז מהמקלדת בלבד, ו"דלג" לא נשמר. (בוצע 2026-11-03.) (סטייה: "דלג" נשמר רק בזיכרון של הדף, ולכן טעינה מחדש מחזירה את מה שדולג; התור ממוין כמו הספרייה, הכוכב החדש ראשון, ומחכה לקריאה הראשונה של נתוני המשתמש, כדי שריפו מסווג לא ייספר. המקש `d` (מעקב) ייכנס ב-P5, והצעות התגים של Triage.dc.html ב-P6 (auto-tag). פס ההתקדמות מתמלא בצבע ההפוך ולא בצבע ההדגשה, כי לפי D50 ההדגשה רק לשלושה מצבים.) (2026-11-03, במיזוג עם תיקוני ה-UI של P3: כשקריאת נתוני המשתמש נכשלת, התור ב-`#/unsorted` מציג את השגיאה במקום "טוען", ולא נבנה מנתונים שלא נקראו.) (2026-11-03, תיקוני סקירת קוד של שלב 4, H1 ו-M1: מקש של אות לטינית מזוהה לפי האות, ומקש של פריסה אחרת (עברית) לפי המקש הפיזי (`code`), כך שהטריאז׳ עובד בלי להחליף שפה, כמו המקש `d` של P5; ה-listener נרשם ב-layout effect, כך שמקש מיד אחרי כרטיס חדש לא מגיע ל-listener של הרינדור הקודם. הכרטיס מוצמד לריפו שלו בזמן הרינדור, כך שכוכב חדש שממוין מעליו (סנכרון, לשונית אחרת) לא מחליף את הכרטיס ואת הפוקוס תוך כדי הקלדה.)
- [x] **T4.09** RED→GREEN: תיקיות בייצוא ובייבוא. קבלה: round-trip כולל תיקיות. (בוצע 2026-11-03.) (סטייה: ייבוא במצב merge מאחד תיקייה מהקובץ עם תיקייה מקומית חיה באותו שם ותחת אותו הורה, כמו כלל המיזוג של 3.7 וכמו תגים, ורק אז מריץ `repairTree`; כל תיקון נחתם כשינוי של המכשיר הזה. חברות חיה או קישור חי של תיקייה שאינה בקובץ – הקובץ נדחה.) (2026-11-03, במיזוג עם תיקוני הסקירה של P3: בדיקת החתימות מהעתיד (M3) חלה גם על `folders` ו-`folderItems`.) (2026-11-03, תיקוני סקירת קוד של שלב 4, M8 ו-L1: תיקייה מהקובץ שה-id שלה קיים במכשיר (חיה או tombstone) לא מתאחדת לפי שם עם תיקייה אחרת, כמו כלל התגים; התצוגה המקדימה אומרת כמה תיקיות תיקון העץ יעביר או ישנה את שמן (R25).)
- [x] **T4.10** [תלוי G1] RED→GREEN: `github-api/graphql-client.ts` (קיים מ-T3.24; כאן מורחב ל-Lists) ו-`github-lists/{lists-graphql,lists-read,membership-index,import-lists}.ts`, ופילטר "לא באף רשימה". קבלה: Lists מיובאות בלי שום מוטציה, ויש דפדוף מעבר ל-100 פריטים. אם אין הרשאת קריאה – מדלגים ומתעדים. (בוצע 2026-11-03.) (סטייה: `graphql-client.ts` לא שונה – השאילתות של Lists יושבות ב-`lists-graphql.ts` ומשתמשות ב-client כמו שהוא. לפי ברירת המחדל הזמנית של G1, תשובה שדוחה גישה – FORBIDDEN, INSUFFICIENT_SCOPES או HTTP 403 – היא דילוג מתועד (`errors.lists.noAccess`) שלא כותב כלום; ייבוא בפועל מחכה להכרעת G1 אחרי הרצת S1 ולטוקן classic עם scope `user` מהמשתמש, וכפתור הייבוא שייך לחלק ה-UI.) (2026-11-03, במיזוג: ההודעה `lists/import {}` מדפי התוסף ב-`shared/messaging/protocol.ts`, עם תשובה ב-Zod: המונים של הייבוא או הדילוג המתועד. ה-handler ברקע, `github-lists/lists-handlers.ts`, בונה את לקוח ה-GraphQL מהטוקן השמור על ה-base של לקוח ה-REST דרך `corpus/sync-clients.ts` (M1), ומריץ את `importLists` עם מקור ה-sync meta של ההקשר (M4). טוקן שלא יכול לקרוא Lists מחזיר `skipped` ולא שגיאה; בלי טוקן שמור התשובה היא `errors.sync.noToken` ולא נשלחת שום בקשה; קריאה שנכשלה מחזירה את מפתח השגיאה שלה ולא כותבת כלום. עדיין אין כפתור ב-UI.) (2026-11-03, חלק ה-UI: הכפתור "ייבוא הרשימות מ-GitHub" בחלק "תיקיות" של סרגל הצד שולח `lists/import {}` ומציג את המונים, או את `errors.lists.noAccess`, שכבר מסביר שנדרש טוקן classic עם scope user. אין לייבוא E2E, כי לשרת הדמה אין route של Lists.) (2026-11-03, תיקוני סקירת קוד של שלב 4, M4, M6, L5 ו-L10: כל שורה ב-`listsSnapshot` שומרת את `folderId` של התיקייה שלה, וריצה נוספת מוצאת אותה לפי ה-id גם אחרי שינוי שם או העברה; נוספים רק פריטים שחדשים מאז הייבוא הקודם, חברות שהמשתמש סיים אחריו לא חוזרת, ותיקייה שנמחקה אחריו לא נוצרת שוב (הפריטים שלה נספרים כמדולגים). קריאה שלא מצאה אף רשימה לא מוחקת את ה-snapshot הקודם ומוצגת כ"לא נמצאו רשימות". אזור סטטוס אחד נשאר בדף ואומר את העבודה, התוצאה או השגיאה, והכפתור נשאר בפוקוס בזמן הייבוא (`aria-disabled`). הפילטר "לא באף רשימה ב-GitHub" הוא תיבת סימון בסרגל הפילטרים, וכל מעבר תצוגה ו"ניקוי" מבטלים אותו.) (סטייה, M6: התיבה מוצגת כשיש snapshot, וגם כשה-hash מפעיל את הפילטר בלי snapshot, כדי שקישור עם `nolist=1` לא יסתיר ריפוזיטוריז בלי דרך לבטל אותו.)
- [x] **T4.11** E2E: `tests/e2e/folders-unsorted.spec.ts`. קבלה: עובר ב-Chromium. (בוצע 2026-11-03.)
- [x] **T4.13** RED→GREEN: קישורי תיקייה (FR-17): `LinksSection` בכותרת של `FolderView`, עם `folderId` כבעלים, ומחיקת תיקייה מעבירה את הקישורים שלה ל-tombstone. קבלה: אותן ולידציות ואותה תקרה כמו בריפו; קישורי תיקייה לא נספרים ב-chip של הריפוזיטוריז שבה; round-trip של ייצוא כולל קישורי תיקייה. (חלק הלוגיקה בוצע 2026-11-03: קישור על תיקייה דורש תיקייה חיה, עם אותן ולידציות ותקרה; מחיקת תיקייה מעבירה ל-tombstone רק את הקישורים שלה; ה-chip סופר רק קישורי ריפו; round-trip של ייצוא כולל קישורי תיקייה. ממתין לחלק ה-UI: `LinksSection` בכותרת של `FolderView`.) (בוצע 2026-11-03.) (חלק ה-UI: `LinksSection` ו-`LinkForm` מקבלים כל בעלים, `{ repoId }` או `{ folderId }`, והכותרת של `FolderView` מציגה "קישורים לתיקייה"; הקריאה מפאנל הפרטים לא השתנתה.)
- [x] **T4.14** RED→GREEN: מודל העץ (FR-18): `parentId` ו-`position` ב-`folder-store` ובסכמת הייצוא, ו-`folders/folder-tree.ts` (בניית עץ, רמה, צאצאים, זיהוי מעגל ו-`repairTree`). קבלה: מעגל, רמה 5 ושם כפול בין תיקיות אחיות (אחרי trim, NFC ובלי תלות ברישיות) נדחים, ושם זהה תחת הורים שונים מותר; `repairTree` דטרמיניסטי, אידמפוטנטי ומתקן מעגל, תיקייה יתומה וחריגת עומק; קלטים מוקפאים לא משתנים; round-trip שומר את העץ; קובץ בלי `parentId` מיובא עם כל התיקיות ברמה העליונה; קובץ שהעץ בו לא תקין נדחה. (בוצע 2026-11-03.) (סטייה: ל-`repairTree` נוסף כלל רביעי, אחרי שלושת הכללים של 3.7: שתי תיקיות אחיות באותו שם – זו שתיקון הזיז, ואחרת החדשה יותר, מקבלת " (2)", אחרת העץ המתוקן לא תקין. ה-PRD לא קבע אורך, ולכן שם של תיקייה עד 100 תווים ותיאור עד 500. הפעולות של T4.17 ב-`folder-store` – העברה, שינוי שם ומחיקה – ו-`moveTargets` ב-`folder-tree` בוצעו כאן; `MoveFolderDialog.tsx` שייך לחלק ה-UI.) (2026-11-03, תיקון סקירת קוד של שלב 4, M7: בדיקת העץ ותיקונו לינאריים: הרמות מחושבות במעבר אחד מהרמה העליונה למטה, תיקייה שהמעבר לא מגיע אליה נמצאת במעגל, ותיקון העומק מעלה בבת אחת את התיקיות ברמות 5, 9, 13 וכן הלאה, באותו סדר תיקונים כמו קודם; שרשרת או מעגל של 5,000 תיקיות נבדקים ומתוקנים באלפיות שנייה.)
- [x] **T4.15** RED→GREEN: `FolderTree.tsx` בסרגל הצד ו-`FolderTreePicker.tsx` (בורר כעץ בפאנל הפרטים ובתור הטריאז'; גם bulk ב-P6 ו-popup השמירה ב-P7 משתמשים בו), עם קיפול ופתיחה שנשמרים ב-`ui.collapsedFolders`. קבלה: דפוס tree של WAI-ARIA עם `aria-expanded`; חצים, Home ו-End עובדים מהמקלדת בלבד, וב-RTL החצים ימינה ושמאלה מתהפכים; המצב המקופל שורד טעינה מחדש ולא נכנס לייצוא. (בוצע 2026-11-03.) (סטייה: רק הקיפול של העץ בסרגל הצד נשמר ב-`ui.collapsedFolders`, כמו בסעיף 3.4; בבורר שבפאנל הפרטים ובתור הטריאז׳ הקיפול מקומי ולא נשמר. החץ שפותח וסוגר שורה בעכבר לא נמצא בסדר ה-Tab, כי בדפוס של WAI-ARIA החצים במקלדת עושים זאת.)
- [x] **T4.16** RED→GREEN: `FolderBreadcrumbs.tsx` והפעולה "תת-תיקייה חדשה" בכותרת של `FolderView`. קבלה: פירורי הלחם מציגים את הנתיב מהרמה העליונה, וכל פריט בהם מנווט לתיקייה שלו; "תת-תיקייה חדשה" חסומה ברמה 4, עם הסבר. (בוצע 2026-11-03.) (סטייה: לתיקייה ברמה העליונה אין פירורי לחם, כמו ב-Main.dc.html, כי הנתיב שלה הוא רק היא.)
- [x] **T4.17** RED→GREEN: העברה, שינוי שם ומחיקה (`MoveFolderDialog.tsx` ופעולות ב-`folder-store`). קבלה: "העברה אל…" מציעה רק יעדים חוקיים (לא התיקייה עצמה, לא צאצא שלה, ובלי לחרוג מ-4 רמות); התנגשות שם בין תיקיות אחיות נדחית עם הודעה; מחיקה מעלה את תת-התיקיות הישירות רמה אחת, עם סיומת " (2)" בהתנגשות; החברויות והקישורים של התיקייה שנמחקה הופכים ל-tombstone, וכל הריפוזיטוריז נשארים; גרירה – אופציונלית, וכל פעולה זמינה גם בלי עכבר. (בוצע 2026-11-03.) (סטייה: גרירה לא מומשה (אופציונלית). "העברה אל…" לא מציעה את תיקיית האב הנוכחית, כי התיקייה כבר שם. הדיאלוגים בנויים על `shared/ui/Dialog.tsx`, דיאלוג מודאלי שלוכד את Tab ונסגר ב-Escape, ולא על `<dialog>`, כי ל-jsdom אין `showModal`. אחרי מחיקה מוצגת תיקיית האב, או הספרייה.) (2026-11-03, תיקוני סקירת קוד של שלב 4, M2, M3 ו-L2: בדיאלוג, קבוצת כפתורי רדיו היא עצירת Tab אחת, פוקוס שנוחת מחוץ לדיאלוג חוזר אליו, לחיצה על הרקע לא מזיזה את הפוקוס, ו-Escape סוגר אותו מכל מקום; אישור המחיקה הוא `alertdialog` שמתואר בטקסט שלו, והפוקוס הראשון על "ביטול". מעבר מתיקייה לתיקייה (תת-תיקייה חדשה, פירורי לחם, תיקיית האב אחרי מחיקה) מעביר את הפוקוס לכותרת החדשה כשהפוקוס הלך עם הכותרת הקודמת, ותיקייה חדשה שעוד לא נקראה מוצגת כ"טוען" ולא כ"כבר לא קיימת".)
- [x] **T4.18** RED→GREEN: סינון ומונים שכוללים צאצאים (`search/repo-view.ts` עם תיקיות האב של כל תיקייה, `search/filters.ts`, והמונים ב-`FolderTree`). קבלה: בחירה של תיקיית אב מציגה גם את הריפוזיטוריז של הצאצאים שלה; ריפו שנמצא בשתי תת-תיקיות נספר פעם אחת; ריפו בתיקייה בכל רמה לא נחשב "לא מסווג"; 10,000 ריפוזיטוריז ו-200 תיקיות עומדים בתקציב של 50ms. (בוצע 2026-11-03.)
- [x] **T4.19** E2E: `tests/e2e/folder-tree.spec.ts`: יצירת תת-תיקייה, העברה, שינוי שם, מחיקה שמעלה תת-תיקיות, ובחירה של תיקיית אב. קבלה: עובר ב-Chromium. (בוצע 2026-11-03.)
- [x] **T4.20** RED→GREEN: `owners/owner-groups.ts` ו-`owners/OwnersSection.tsx` (FR-20): חלק "ארגונים" בסרגל הצד, עם אייקון שונה מזה של התיקיות, ופילטר `owner` ב-`search/filters.ts` וב-`query-state`. קבלה: המונים סופרים ריפוזיטוריז פעילים משלושת המקורות, בלי `gone`; הסדר מהגדול לקטן, ובשוויון לפי שם; 8 הראשונים ו"עוד"; בחירה מסננת את הרשימה ונשמרת ב-hash; נגיש מהמקלדת; 50ms ל-10,000 ריפוזיטוריז נשמר. (חלק הלוגיקה בוצע 2026-11-03: `owners/owner-groups.ts` – מונים משלושת המקורות בלי `gone`, סדר ושוויון, 8 ו"עוד" – ופילטר `owner` ב-`filters` וב-hash, בתקציב של 50ms ל-10,000. ממתין לחלק ה-UI: `OwnersSection.tsx` עם אייקון ונגישות מהמקלדת.) (בוצע 2026-11-03.) (חלק ה-UI: `OwnersSection` עם אייקון של בניין, 8 הגדולים וכפתור "עוד", ו-`OwnerHead` עם קישור לבעלים ב-GitHub; בעלים שנבחר מתוך "עוד" משאיר את הרשימה פתוחה.)
- [ ] **T4.12** שער ו-PR. קבלה: ה-PR פתוח – עצירה לסקירה. (2026-11-03: סקירת קוד של שלב 4 בוצעה: 0 קריטי, 1 גבוה, 8 בינוני ו-10 נמוך. תוקנו: H1, M1, M2, M3, M4, M5, M6, M7, M8, L1, L2 (חוץ ממחיקה של תיקייה ברמה העליונה: הספרייה שמוצגת אחריה לא לוקחת את הפוקוס, כי פוקוס על הכותרת שלה בזמן העלייה היה לוקח אותו גם בטעינה הראשונה של הדף), L3 (מה שנשאר אחרי המיזוג: המונה של "לא מסווג" לא מוצג לפני הקריאה הראשונה ואחרי קריאה שנכשלה), L4, L5, L6, L7, L8, L9 ו-L10.)

### Phase 5 — תאריכי מעקב ותזכורות
- [x] **T5.01** ענף `feat/p5-follow-ups`. קבלה: הענף קיים. (סטייה: חלק A של השלב רץ במקביל ב-worktree נפרד, בענף `wip/p5a`; המתאם יוצר את `feat/p5-follow-ups` בזמן המיזוג.) (בוצע 2026-11-03. עד שהמתאם יוצר את `feat/p5-follow-ups` מעל ה-UI של P4, קו הענף הוא `wip/p5-merge`: הוא נוצר מ-`feat/p4-folders-unsorted` עם הלוגיקה של P4 (לפני ה-UI של P4), ו-`wip/p5a` מוזג אליו ב-merge commit. בפתרון הקונפליקטים נשמרו תיקוני הסקירה של P3 ומיזוג P4: ב-`export-file-schema` התקרות של M5 (`MAX_FILE_RECORDS`, `too-many`) ובדיקת החתימות מהעתיד (M3) נשארו, ו-`findUnsupported` הוסר, כי מעקבים נקראים עכשיו בסכמה של ה-store כמו כל רשומה; ב-`import-preview` נשארו `planTagMerge` ו-`planLinkMerge`, ומעקבים ממוזגים לפי last-write-wins לכל ריפו ונספרים ליד ההערות; ב-`open-dashboard` ה-route של P5 עובר דרך `bringToFront` של תיקון P2, כך שלשונית שנסגרה בינתיים עדיין נופלת ל-`tabs.create`, עם ה-route. Dexie v4 נכנסה אחרי v3 של P4, בלי פער. תיקון קומפילציה: `SortMenu.tsx` נותן תווית לכל מפתח מיון, ולכן נוספו `due: 'sort.due'` והמפתח `sort.due` בסוף en ו-he.)
- [x] **T5.02** RED→GREEN: Dexie v4 (`followUps`, עם אינדקס `nextFireAt`). קבלה: בדיקת המיגרציה עוברת. (בוצע 2026-11-03. גרסה 4 מוסיפה את `followUps` עם המפתח `repoId` והאינדקס `nextFireAt`; בדיקת המיגרציה מ-v3 מראה שכל הטבלאות והרשומות נשמרו, ומעקב שבוצע או tombstone, שה-`nextFireAt` שלהם ריק, לא נכנסים לאינדקס (A29).)
- [x] **T5.03** RED→GREEN: `follow-ups/due-calc.ts`. קבלה: הקבוצות והבחירות המהירות נכונות, כולל מעברי שעון ב-`Asia/Jerusalem` וב-`America/New_York`. (בוצע 2026-11-03. הקבוצות לפי זמן ההתראה (`nextFireAt`, כך ש-snooze מזיז את הפריט): overdue – הזמן הגיע (מה שה-badge סופר); today – שאר היום המקומי; week – 7 הימים המקומיים הבאים, ממחר ועד אותו יום בשבוע הבא, כך ש"עוד שבוע" נכנס אליה; later – כל מה שאחריהם. כל הבחירות המהירות נוחתות ב-09:00 בשעון המקומי: מחר, עוד 3 ימים, עוד שבוע ועוד חודש קלנדרי (ובחודש קצר יותר – היום האחרון שלו). תאריך חופשי מקבל שעה אופציונלית (ברירת המחדל 09:00); שעה שנופלת בפער של המעבר לשעון קיץ זזה קדימה, ושעה שקורית פעמיים במעבר לשעון חורף מקבלת את המופע המוקדם. אזור הזמן תמיד פרמטר, והבדיקות מאמתות קודם מול Intl את תאריכי המעבר של 2026.) (סטייה: בלי date-fns (D29). החישוב ב-`shared/time/zoned-time.ts` עם Intl בלבד: בלי תלות חדשה בדיסק כמעט מלא, ו-date-fns לבדו גם לא מחשב באזור זמן שאינו האזור המקומי.)
- [x] **T5.04** RED→GREEN: `follow-ups/{follow-up-store,snooze}.ts`. קבלה: `nextFireAt = snoozedUntil ?? dueAt`, ו-done מוציא את הפריט מהאינדקס. (בוצע 2026-11-03. `set` פותח מעקב (ומנקה snooze ואת סימון ההתראה האחרון, כך שתאריך חדש מתריע שוב); `snooze` רק לזמן עתידי; `complete` שומר את הרשומה כ-done בלי `nextFireAt`; `remove` משאיר tombstone בלי הסיבה. הסכמה (`follow-up-schema.ts`) כותבת כל זמן בצורה הקנונית של `toISOString()`, כי האינדקס משווה מחרוזות, ובודקת ש-`nextFireAt` מתאים למצב. סימון התראה (`lastNotifiedAt`) לא חותם את הרשומה מחדש, כדי שב-Gist sync (P8) הוא לא יגבר על עריכה ממכשיר אחר.)
- [x] **T5.05** RED→GREEN: `follow-ups/reminder-scheduler.ts`. קבלה: פריט שזמנו הוחמץ בזמן "כיבוי" מתריע בהפעלה הבאה. (בוצע 2026-11-03. `followups:check` כל 15 דקות ו-`followups:next` חד-פעמי לפריט הקרוב (D17), שמובטחים בכל הפעלה של ה-worker וגם ב-`onStartup` וב-`onInstalled`, שמריצים catch-up. העבודה רצה משימה אחרי משימה, כך ששני alarms יחד לא מתריעים פעמיים. `registerFollowUpReminders()` היא הקריאה היחידה ל-`background.ts`, ו-`refresh()` מעדכן את ה-badge ואת ה-alarm אחרי עריכה בלוח, בלי התראות. ממתין לחיבור בזמן המיזוג: הקריאה ב-`background.ts`, ו-`reposWithLiveFollowUp` מ-`follow-ups/follow-up-probe.ts` (קורא את `followUps`; רק מעקב פתוח נחשב) ב-`corpus/user-data-probe` ובטרנזקציית הניקוי.) (2026-11-03, במיזוג: `registerFollowUpReminders()` נקראת פעם אחת, באופן סינכרוני, ב-`background.ts` ליד ה-sync scheduler, ובדיקה ב-`tests/entrypoints/background.test.ts` מוודאת קריאה אחת לפני כל `await` ואת ה-alarm `followups:check`. `createUserDataProbe` שואל גם את `reposWithLiveFollowUp`, ו-`userDataTables` של `corpus/` כולל את `followUps`, כך שה-probe רץ בתוך טרנזקציות ה-reconcile וה-purge: רק מעקב פתוח שומר ריפו `gone` בניקוי של 30 יום, ומעקב שבוצע או נמחק לא שומר. אחרי ייבוא ואחרי sync אין רענון מיידי של ה-badge ושל `followups:next`: הבדיקה הבאה, תוך 15 דקות, מעדכנת; חלק ה-UI יקרא ל-`createReminderScheduler().refresh()` אחרי עריכת מעקב.)
- [x] **T5.06** RED→GREEN: `follow-ups/{notifier,badge}.ts` ובקשת ההרשאה האופציונלית. קבלה: בלי הרשאה רק badge; התראה אחת לכל `nextFireAt`; מעל 3 פריטים – סיכום. (בוצע 2026-11-03. עד 3 פריטים – התראה לכל ריפו, עם מזהה קבוע `follow-up:<repoId>`; יותר – התראת סיכום אחת. בלי ההרשאה, או כשה-API חסר, מוצג רק badge ושום פריט לא מסומן, כך שאחרי הענקת ההרשאה כל פריט מתריע פעם אחת. פריט שהדפדפן סירב להציג ינוסה שוב בבדיקה הבאה. לחיצה פותחת את `dashboard.html#/due` (`openDashboard` מקבלת route). ה-badge מציג את מספר הפריטים שזמנם הגיע, לבן על אדום (D50), עם `99+`. `requestNotificationPermission()` (`notification-permission.ts`) חייבת לרוץ בתוך handler של לחיצה, לפני כל `await`. ממתין לחיבור בזמן המיזוג: `optional_permissions: ['notifications']` ב-`wxt.config.ts`.) (סטייה: כפתורי snooze בהתראה עוברים ל-T10.04, כי Firefox דוחה אותם (A17); האייקון של ההתראה הוא PNG מוטמע (data URL) של סימן המותג, כי בחבילה עוד אין קובצי אייקון; שפת ההתראות היא עברית, ברירת המחדל, עד שתהיה הגדרת שפה שמורה – דרך `locale` מוזרק.) (2026-11-03, במיזוג: `optional_permissions: ['notifications']` ב-`wxt.config.ts` לשלושת הדפדפנים וב-`scripts/manifest-expectations.ts`, עם בדיקות ב-`tests/build`, ו-`check:build` עובר. המתרגם עוטף עכשיו כל פרמטר מחרוזת ב-FSI ו-PDI (תיקון בידי של P2), ולכן שם הריפו בכותרת ההתראה וברשימת הסיכום מבודד לכיוון שלו; הציפיות בבדיקות של ה-notifier עודכנו, וה-notifier לא השתנה.) (2026-11-03, חלק ה-UI: שפת ההתראות נקראת עכשיו מ-`settings.v1` בכל התראה, דרך `savedLocale` ב-`background.ts`, כך שהסטייה על שפת ההתראות נסגרה – ראו T5.07.)
- [x] **T5.07** RED→GREEN: `FollowUpPicker.tsx`, `DueView.tsx`, מיון לפי תאריך מעקב, פילטר overdue ומקש `d`. קבלה: הבדיקות עוברות. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `RepoView` מקבל את המעקב הפתוח ואת `followUpAt`; פילטר `due` (overdue, today, week, later, scheduled, none) ו-`dueCounts` לפי זמן ההתראה, עם now ואזור זמן מוזרקים; מיון `due` מהקרוב לרחוק, ובלי תאריך בסוף בשני הכיוונים; הפרמטר `due` ב-hash אחרי הפרמטרים של P4; 10,000 ריפוזיטוריז עם מעקבים נשארים בתקציב של 50ms; מקש `d` ב-`follow-ups/triage-key.ts` (לפי התו בפריסה לטינית, ולפי המקש הפיזי בפריסה אחרת, למשל עברית), כי `folders/triage-keys.ts` עוד לא קיים. ממתין לחלק ה-UI: `FollowUpPicker.tsx`, `DueView.tsx` (`#/due`) וחיבור המקש לתור.) (2026-11-03, במיזוג: מיון `due` כבר מופיע בתפריט המיון, כי `SortMenu.tsx` נותן תווית לכל מפתח מיון: נוספו `due: 'sort.due'` והמפתח `sort.due` ('Follow-up date' / 'תאריך מעקב', כמו בעיצוב) – חלק ה-UI לא צריך להוסיף אותם שוב. `dashboard-ui/use-live-user-data.ts` עדיין קורא רק את טבלאות P3, ולכן `RepoView.followUp` ריק בלוח עד שחלק ה-UI יוסיף לו את `followUps`; `queryRepos`, `createFilterPredicate` ו-`dueCounts` מקבלים `FilterContext` אופציונלי (`now`, `timeZone`, וברירת המחדל היא השעון והאזור של המערכת).) (בוצע 2026-11-03. חלק ה-UI: chip של תאריך המעקב בתחילת השורה התחתונה של הכרטיס וליד השם בשורה הצפופה – due היום הוא המצב היחיד עם צבע ההדגשה (`data-due="today"` עם החלק `data-hl="due-today"`), באיחור על מילוי ה-danger ותאריך מאוחר יותר במסגרת רגילה, והטקסט סופר ימים מקומיים באזור הזמן של הדפדפן (`follow-ups/due-label.ts`). `FollowUpPicker` עם ארבע הבחירות המהירות, תאריך אחר עם שעה אופציונלית (09:00 בלי שעה) וסיבה אופציונלית; סעיף מעקב בפאנל הפרטים אחרי סעיף התיקיות, עם בוצע, דחייה (הבחירות המהירות) והסרה; `DueView` ב-`#/due` בארבע קבוצות (באיחור, היום, 7 הימים הבאים, בהמשך) עם דחייה ובוצע לכל פריט, והשם פותח את הפרטים; כניסה "מעקב" בתצוגות של סרגל הצד עם המונה של `dueCounts` ו"N באיחור" על מילוי ה-danger; פילטר "מעקב" בסרגל הפילטרים, עם באיחור בין האפשרויות; המקש `d` בתור הטריאז' פותח את ה-picker בדיאלוג (`isFollowUpTriageKey`, כך שגם המקש הפיזי בפריסה עברית עובד) ומופיע במקרא אחרי `f`. כל עריכה (קביעה, דחייה, בוצע, הסרה), וגם ייבוא וביטול ייבוא, קוראים ל-`createReminderScheduler().refresh()`, כך שה-badge וה-alarm הבא מתעדכנים מיד. בקשת ההרשאה `notifications` בכפתור "הפעלת התראות" (בסעיף המעקב ובראש `#/due`), ו-`requestNotificationPermission()` הוא ה-`await` הראשון של הלחיצה; בלי ההרשאה הממשק אומר שרק ה-badge על אייקון התוסף מראה מה הגיע זמנו. `use-live-user-data` קורא גם את `followUps` (באותו קצב ועם `failed`), ו-`createUserStores` כולל את ה-store של המעקבים. ההתראות מדברות בשפת הממשק השמורה ב-`settings.v1` (`savedLocale` ב-`background.ts`).) (סטייה: סעיף המעקב בפאנל הפרטים בא אחרי סעיף התיקיות, לפי הבריף, ולא לפניו כמו ב-Main.dc.html (04 לפני 05). `#/due` הוא דף מקובץ לפי קבוצות עם דחייה ובוצע, ולא תצוגת ספרייה ממוינת לפי תאריך המעקב כמו בעיצוב; המיון לפי תאריך המעקב נשאר בתפריט המיון של הספרייה. פילטר overdue הוא select בסרגל הפילטרים, כמו שאר הפילטרים, ולא אריחי ה"סינון המהיר" של העיצוב, שלא נבנו גם בשלבים הקודמים. תאריך אחר בעבר מתקבל, והמעקב באיחור מיד: ה-store מקבל אותו, ורק snooze מסרב לעבר. מעקב של ריפו שאינו בספרייה (למשל אחרי ייבוא מחשבון אחר) מוצג ב-`#/due` לפי ה-id, כדי שתמיד אפשר יהיה לנקות את ה-badge שלו; מונה סרגל הצד (`dueCounts`) סופר רק ריפוזיטוריז שבספרייה.)
- [x] **T5.08** RED→GREEN: תאריכי מעקב בייצוא ובייבוא. קבלה: round-trip כולל תאריכי מעקב. (בוצע 2026-11-03. הקובץ כולל את כל המעקבים, כולל done ו-tombstones, ממוינים לפי ריפו. הייבוא בודק כל רשומה בסכמה של ה-store – זמן התראה שלא מתאים למצב, או אותו ריפו פעמיים, דוחים את הקובץ – וכותב זמנים בצורה הקנונית; merge לפי last-write-wins, replace מוחק מעקבים מקומיים שאין בקובץ, ו-undo משחזר אותם. `schemaVersion` נשאר 2, כי השדה היה בקובץ כבר מגרסה 1, ריק עד עכשיו. השגיאה `unsupported-content` נשארת לאוספים של שלבים הבאים.) (2026-11-03, במיזוג עם תיקוני הסקירה של P3 ומיזוג P4: בדיקת החתימות מהעתיד (M3) חלה גם על `followUps` – `updatedAt` או `deletedAt` יותר מיום אחרי זמן הייבוא דוחים את הקובץ, ואילו `dueAt`, `snoozedUntil` ו-`nextFireAt` רחוקים בעתיד מתקבלים, כי הם מועדים ולא חתימות; התקרה של M5 ל-`followUps` (50,000) נבדקת עם שאר האוספים; merge ו-replace כותבים מעקבים באותה `stampedTransaction` של הייבוא, ו-undo משחזר גם אותם.)
- [x] **T5.09** E2E: `tests/e2e/due-reminders.spec.ts`. קבלה: פריט שזמנו עבר מציג badge, ו-snooze מעלים אותו. (בוצע 2026-11-03. מול שרת ה-mock המקומי: מעקב שנקבע בפאנל הפרטים לתאריך לפני יומיים מציג "1" ב-badge – שנקרא ב-service worker דרך `chrome.action.getBadgeText` – כניסת "מעקב" בסרגל הצד אומרת שהוא באיחור, ו-snooze ל"מחר 09:00" ב-`#/due` מוריד את ה-badge ומעביר אותו ל-7 הימים הבאים. ההרשאה `notifications` לא ניתנת בבדיקה, כך שה-badge הוא התזכורת. ה-E2E של התור הלא מסווג מצביע עכשיו על כפתור "לא מסווג" בשמו, כי "תצוגות" כוללת גם את "מעקב".) (2026-11-03, סקירת קוד M3: ה-badge נקרא עכשיו דרך דף הלוח, שיש לו אותם APIs, ולא דרך service worker שנתפס פעם אחת. המעקב נקבע לצהריים לפני 3 ימים, והטקסט נבדק מול `/days overdue/`. אחרי שה-badge מראה 1, הדף מנקה אותו ויוצר את `followups:next` שנייה קדימה; רק ה-background מאזין ל-alarms, ולכן רק הבדיקה שלו (`runCheck`) יכולה להחזיר את ה-1. הבדיקה מוודאת גם ש-`followups:check` קיים עם `periodInMinutes` 15. בדיקת נגד עם שם alarm אחר נכשלה, כלומר הבדיקה באמת תלויה במסלול של ה-worker.)
- [ ] **T5.10** [ידני] להפעיל מחדש את הדפדפן עם פריט שזמנו עבר. קבלה: התראה או badge מופיעים תוך דקה מההפעלה. (ממתין למשתמש: בדיקה ידנית בדפדפן אמיתי – לקבוע מעקב שזמנו עבר, לסגור את הדפדפן לגמרי ולפתוח אותו שוב, ולוודא שהתראה (עם ההרשאה) או badge (בלי) מופיעים תוך דקה. הפעלה מחדש של הדפדפן לא נבדקת אוטומטית בסביבה הזו.) (2026-11-03, סקירת קוד L8: בבדיקה הידנית, גם ב-Firefox – לוודא שלחיצה על התראה אחרי שה-background (ה-event page של MV3) הושעה מעירה אותו ופותחת את `dashboard.html#/due`; אם לא, הלחיצה לא עושה כלום, ויש לרשום את זה לבדיקות של T10.)
- [ ] **T5.11** שער ו-PR. קבלה: ה-PR פתוח – עצירה לסקירה. (2026-11-03: סקירת קוד של שלב 5 בוצעה: 0 קריטי, 0 גבוה, 3 בינוני ו-10 נמוך. תוקנו: M1 – סימון התראה (`lastNotifiedAt`) שמקדים את השעון לא נחשב, כך ששעון שרץ קדימה לא משתיק פריט לתמיד, וייבוא כותב סימון שאחרי זמן הייבוא כריק (`import-follow-ups.ts`; ב-undo של ייבוא לא, כי הגיבוי הוא נתוני המכשיר עצמו, ותיקון ה-store מכסה גם אותו); M2 – אחרי "בוצע" ו"הסרת התאריך" בפאנל הפרטים הפוקוס עובר לכותרת הסעיף (`tabIndex={-1}`), כמו ב-`DueView`, כך ש-Escape ממשיך לסגור את הפאנל; `ReminderNotice` אומר את תוצאת הבקשה ב-`role="status"` שקיים מההתחלה (מוסתר ויזואלית, כדי שלא יוכרז בכל פתיחה של הפאנל), והענקה, שמעלימה את הכפתור, מעבירה את הפוקוס לכותרת הסעיף או התצוגה; M3 – ראו T5.09; L1 – Web Lock משותף, `follow-up-reminders`, סביב בדיקה, רענון ועדכון ה-alarms, ב-worker ובכל לשונית (`reminder-lock.ts`; בלי ה-API העבודה רצה מיד); L2 – `markNotified` מקבל זוגות של ריפו ו-`nextFireAt`, ומסמן רק רשומה שזמן ההתראה שלה לא השתנה בינתיים; L3 – snooze מציע רק בחירות מהירות שמאוחרות מזמן ההתראה הנוכחי; למעקב שעוד לא הגיע זמנו הפעולה נקראת "שינוי", ובלי בחירה מאוחרת יותר אין תפריט (ה-picker בפאנל הפרטים מקבל כל תאריך); L4 – אחרי עריכה מוצלחת ההתראה של הריפו נמחקת ממרכז ההתראות; L5 – "דחייה" ו"בוצע" בשורות של `#/due` מתוארים בשם הריפו (`aria-describedby`), נוספה בדיקה לפוקוס על הכותרת ב-`DueView`, והענקה באחד ה-`ReminderNotice` מגיעה לשאר ה-notices בדף (`grant-channel.ts`); L6 – `min` של שדה התאריך הוא היום באזור הזמן של הדף, כרמז ללוח השנה בלבד: הטופס `noValidate`, כך שתאריך בעבר עדיין מתקבל ובאיחור מיד; שנה מתחת ל-1000 נדחית; L7 – השאילתה של הספרייה מקבלת את "עכשיו" רק בפילטר מעקב של קבוצת זמן, כך שהתקתוק של 30 שניות לא מריץ אותה שוב סתם; L8 – נוסף לבדיקה הידנית של T5.10; L9 – הקטלוגים פוצלו למודול לכל feature (ראו למטה); L10 – הוחלט בלי הגדרה: הסיבה מוצגת בהתראה רק לריפו שהספרייה יודעת שהוא ציבורי, וריפו פרטי, שמור בלבד או לא מוכר מקבל את ההודעה הכללית; השם נשאר. לפני כן מוזג לענף `feat/p4-folders-unsorted` עם תיקוני הסקירה של P4 (b139df2), עם ארבעת הקונפליקטים הצפויים בלבד.) (2026-11-03, ארגון הקטלוגים (L9): המחרוזות יושבות ב-`src/shared/i18n/catalog/<feature>.en.ts` (`as const satisfies MessageCatalog`) וב-`<feature>.he.ts` (מוקלד `CatalogShape<typeof <feature>En>`), 15 זוגות: app, github-api, auth, corpus, settings, dashboard, tags, notes, links, saved, export-import, folders, owners, github-lists ו-follow-ups. `en.ts` ו-`he.ts` רק פורשים אותם, ו-`en`, `he`, `MessageKey` ו-`Messages` נשארו באותם קבצים, כך שכל import קיים עובד. `catalog-modules.test.ts` בודק שכל מפתח נמצא במודול אחד בדיוק, ושלכל מודול באנגלית יש מודול בעברית עם אותם מפתחות. ענפים מאוחרים יותר (P6, P7) צריכים, כשהם ממזגים את הענף הזה, להעביר את הבלוקים שהוסיפו בסוף `en.ts` ו-`he.ts` למודולים: לקחת את `en.ts` ו-`he.ts` מהענף הזה, ולכל feature חדש להוסיף זוג מודולים ושורת spread אחת בכל אחד מהשניים, או להוסיף את המפתחות למודול הקיים של אותו feature.)

### Phase 6 — פעולות bulk, undo והצעות תיוג
- [x] **T6.01** ענף `feat/p6-bulk-undo-autotag`. קבלה: הענף קיים. (סטייה: חלק A של השלב (הלוגיקה) רץ במקביל ב-worktree נפרד, בענף `wip/p6a` שנוצר מ-`wip/p5-merge`; המתאם יוצר את `feat/p6-bulk-undo-autotag` בזמן המיזוג.) (בוצע 2026-11-03.)
- [x] **T6.02** RED→GREEN: Dexie v5 (`undoLog`). קבלה: בדיקת המיגרציה עוברת. (בוצע 2026-11-03. גרסה 5 מוסיפה את `undoLog` עם המפתח `id` והאינדקס `createdAt`; בדיקת המיגרציה מ-v4 מראה שכל הטבלאות והרשומות נשמרו והיומן ריק. היומן הוא מצב של המכשיר: בלי `SyncMeta`, ולא נכנס לייצוא, ל-Gist או לכלל הניקוי. הטיפוסים ב-`shared/db/undo-types.ts`, והסכמה ב-`bulk/undo-schema.ts`.)
- [x] **T6.03** RED→GREEN: `bulk/selection.ts`. קבלה: toggle, טווח עם shift ובחירת כל המסונן עובדים בלי מוטציות. (בוצע 2026-11-03. פונקציות טהורות על ערך שלא משתנה: toggle שקובע עוגן; shift מהעוגן עד הריפו שנלחץ, לפי סדר הרשימה שעל המסך, והטווח מקבל את המצב שהריפו שנלחץ מקבל (בחירה או ניקוי); "בחירת הכול" מוסיפה את כל מה שעבר את הסינון; `keepVisible` מוריד ריפוזיטוריז שסינון חדש הסתיר, ו-`selectedInOrder` מחזיר את הנבחרים לפי סדר הרשימה.)
- [x] **T6.04** RED→GREEN: `bulk/bulk-plan.ts`. קבלה: כל סוגי הפעולה, זיהוי no-op ואזהרות. (בוצע 2026-11-03. פונקציה טהורה (`bulk/bulk-plan.ts`, עם אוצר המילים ב-`bulk/bulk-types.ts`) מפעולה, מהריפוזיטוריז שנבחרו (`RepoView`) ומאוצר המילים לצעדים: לכל צעד השינויים וה-no-ops עם הסיבה, וריפו שנבחר פעמיים נספר פעם אחת. הפעולות: הוספה והסרה של תג (לפי id, או לפי שם, שיוצר תג או מחיה tombstone), הוספה והסרה מתיקייה, קביעה וניקוי של תאריך מעקב, שמירה וביטול שמירה, unstar עם "להשאיר" או "הסרה", והחלת הצעות auto-tag (צעד לכל תג, עם origin `suggested`). האזהרות, עם מפתח הודעה לכל אחת: תג חדש, ריפוזיטוריז שיוצאים מהספרייה (הנתונים נשמרים), ריפוזיטוריז שנשארים שמורים (D49), יציאה אפשרית מרשימות ב-unstar (ברירת המחדל הזמנית של G2) ותאריך כוכב חדש אחרי undo (A9). קלט שגוי נדחה עם ההודעות של ה-stores, ו-unstar בלי Starring write נדחה כבר בתוכנית.)
- [x] **T6.05** RED→GREEN: `bulk/{bulk-apply,undo-log}.ts`. קבלה: apply ואחריו undo מחזירים מצב זהה, עם שמירה של 20 פעולות או 7 ימים. (בוצע 2026-11-03. `bulk/bulk-apply.ts` כותב תוכנית בטרנזקציה אחת, ובאותה טרנזקציה את הרשומה ב-`undoLog`: לכל רשומה שנכתבה – הרשומה כפי שהייתה לפני (null כשהפעולה יצרה אותה) והחותמת שהפעולה השאירה; בשורת `repos` רק המקורות והסטטוס, לא ה-metadata. כשל בכתיבה מגלגל אחורה גם את היומן, תוכנית שלא משנה כלום לא נרשמת, ותג או תיקייה שנמחקו אחרי התוכנית עוצרים אותה לפני כל כתיבה. שמירה של ריפו `gone` מחזירה גם את השורה לפעילה, כמו שמירה לפי שם. `bulk/undo-log.ts` שומר לכל היותר 20 רשומות ולא יותר מ-7 ימים (D21); undo כותב את הרשומות הקודמות עם חותמת חדשה (tombstone לרשומה שהפעולה יצרה), תגים קודם, ומדלג על רשומה שנערכה אחרי הפעולה (`edited`) או שהתג או התיקייה שלה כבר לא חיים (`depends`), ומדווח עליהן; `inspect` מריץ את ה-undo בטרנזקציה שהוא מבטל, ולכן הדוח מדויק.) (סטייה: "מצב זהה" נבדק כמצב החי – כל הרשומות החיות בלי חותמות ה-SyncMeta, כל שורות `repos` ויומן ה-undo – ולא כהעתק בייט-לבייט: undo חייב לכתוב חותמות חדשות ו-tombstones, אחרת LWW ב-Gist sync (P8) יחזיר את הפעולה שבוטלה.)
- [x] **T6.06** RED→GREEN: מחיקה ומיזוג של תגים דרך ה-undo-log. קבלה: מחיקה של תג בשימוש ניתנת לביטול. (בוצע 2026-11-03. `bulk/tag-actions.ts` עוטף את המחיקה והמיזוג של `tag-store` בטרנזקציה אחת שקוראת את התגים ואת כל התיוגים שלהם לפני ואחרי, ורושמת ביומן כל רשומה שהחותמת שלה השתנתה; ה-store עצמו לא השתנה. מחיקה של תג בשימוש ניתנת לביטול: התג חוזר עם השם והצבע, והריפוזיטוריז עם ה-origin שלהם. תג שנוצר מחדש באותו שם מקבל בחזרה את הריפוזיטוריז שלו; תג שנמחק שוב משאיר אותם. בזמן המיזוג `TagManager` צריך לעבור מ-`stores.tags.remove/merge` ל-`createTagActions`.) (2026-11-03, חלק ה-UI: `TagManager` מוחק וממזג דרך `createTagActions` עם מקור החותמות של הדף, ולא דרך ה-store; שורה מסבירה שאפשר לבטל, וה-status אחרי מחיקה או מיזוג מציע "ביטול".)
- [x] **T6.07** RED→GREEN: `bulk/unstar-runner.ts`. קבלה: בדיקות msw עם fake timers – throttle, כשל חלקי, 403 בלי הרשאה, ו-undo דרך `PUT`. (בוצע 2026-11-03. `bulk/unstar-runner.ts` ו-`bulk/unstar-local.ts`, ו-`unstarRepo` (`DELETE`) ב-`github-api/starred-api.ts`, עם `DELETE` ב-`http-client.ts`. ההרשאה (`canWriteStars`) והטוקן נבדקים לפני כל בקשה; `DELETE` סדרתי, לכל היותר אחד בשנייה; כל הצלחה נכתבת מקומית בטרנזקציה משלה ומצטרפת לרשומת undo אחת של הריצה, כך שהמסד תואם את GitHub גם כשהריצה נעצרת באמצע; ריפו שנדחה מדווח והריצה ממשיכה; 401, 403, rate limit או רשת עוצרים אותה, והשאר מדווח כ"לא נוסה". undo: `PUT` בלי body (כלומר `Content-Length: 0`), אחד בשנייה, ואחריו המצב המקומי חוזר; ריפו ששונה מאז (למשל סומן שוב בכוכב וסונכרן) נשאר כמו שהוא, וריפו שנכשל נשאר ברשומה. בדיקות msw עם טיימר מוזרק ועם vi fake timers.) (עודכן 2026-11-03 ב-T7.23: ה-`unstar-runner` עבר מהקוצב שלו, אחד בשנייה, ל-bucket המשותף `github-api/write-throttle.ts`; ה-API, הלולאה והבדיקות נשמרו, וה-PUT הראשון של undo ממתין עכשיו שנייה אחרי ה-DELETE האחרון.)
- [x] **T6.08** RED→GREEN: `BulkBar.tsx` ו-`BulkPreviewDialog.tsx`. קבלה: אין apply בלי preview, ו-unstar דורש אישור שמציג את המספר. (בוצע 2026-11-03. בחירה: תיבת בחירה בפס של כל כרטיס ובתחילת כל שורה ברשימה הצפופה, מחוץ לסדר ה-Tab (לרשימה נשארת עצירת Tab אחת); לחיצה מחליפה, Shift-לחיצה בוחרת טווח לפי הסדר שעל המסך, "בחירת כל המוצגים" ו"ניקוי"; מהמקלדת רווח על הפריט שבפוקוס, Shift ורווח לטווח ו-Escape לניקוי. הבחירה נשמרת ב-`LibraryPane` מעל הרשימה הווירטואלית, ולכן שורדת גלילה ומעבר תצוגה, ומה שיוצא מהרשימה המוצגת יוצא ממנה (`keepVisible`). כרטיס או שורה שנבחרו מקבלים את צבע ההדגשה דרך `data-selected`. `BulkBar`: מונה, תיוג (הוספה לפי שם או הסרה), תיקייה (בחירה בעץ התיקיות, ואז הוספה או הוצאה), מעקב (סיבה, בחירות מהירות או תאריך), שמירה וביטול שמירה, הצעת תגים, הסרת כוכב וניקוי. `BulkPreviewDialog`: כמה ישתנו ואילו, מה כבר במצב המבוקש ולמה, והאזהרות של התוכנית; תוכנית בלי שינוי לא מציעה החלה. כל החלה עוברת דרך `applyBulkPlan`, ו-status קבוע אומר מה נעשה, עם "ביטול"; קישור קבוע בשורת "בחירת כל המוצגים" מוביל להיסטוריה ב-`#/history`, גם אחרי טעינה מחדש (`UndoHistoryPage`: הכותרות של `list()`, תוצאת `inspect` – כמה אפשר לבטל וכמה נערך מאז – והביטול; ביטול של unstar עובר דרך `undoUnstar` עם אותו חלון התקדמות). המחרוזות החדשות ב-`bulk-messages.ts` וב-`bulk-messages.he.ts`.) (סטייה: טקסט משני על פס או שורה שנבחרו מקבל את צבע הדיו של ההדגשה (#0E0E0E) ולא #333333 של העיצוב, בכלל אחד ב-`states.css`, כדי לשמור על ניגודיות AA גם בערכה הכהה; בדיקת ה-status של מספר התוצאות ב-`LibraryPane.test.tsx` מצביעה עכשיו על ה-status שלה, כי לאזור ה-bulk יש status משלו.) (2026-11-03, אחרי המיזוג עם שלב 5 הסופי: המחרוזות של ה-UI עברו מ-`bulk-messages.ts` ו-`bulk-messages.he.ts` ל-`catalog/bulk-ui.en.ts` ו-`catalog/bulk-ui.he.ts`, ומפתחות הלוגיקה של שלב 6 ותיקוני הסקירה שלה (`errors.bulk.*`, `bulk.warning.*`) ל-`catalog/bulk.en.ts` ו-`catalog/bulk.he.ts`. תיבות הבחירה של הכרטיסים והשורות הן `span` עם `role="checkbox"`, לא `input` טבעי; הן מחוץ לסדר ה-Tab, ורווח, Shift ורווח ו-Escape פועלים על הפריט שבפוקוס. התיבות מוצגות רק במצב בחירה (NFR-04, T2.20): המתג "בחירה" באזור ה-bulk (`aria-pressed`, הפוך כשהוא פעיל), רווח על הפריט שבפוקוס, "בחירת כל המוצגים" או כל בחירה מתחילים אותו; "ניקוי הבחירה" משאיר אותו, והמתג מסיים אותו ומנקה את הבחירה. חלון התיקייה של ה-bulk הוא עץ לבחירה יחידה (`single` ב-`FolderTreePicker`: `aria-selected` ובלי `aria-multiselectable`); ה-undo של unstar מראה כמה בוצעו מתוך כמה מתחילתו; שדה התאריך של המעקב ב-bulk מציע את היום כתאריך המוקדם ביותר (רמז בלבד, כמו L6 של שלב 5); והבדיקות של unstar ב-UI רצות על ה-wait של הדף (`GitHubAccess.wait`) ולא על שניות אמיתיות.) (סטייה: ב-`Main.dc.html` יש תיבת בחירה על כל כרטיס ושורה תמיד; כאן הן מוצגות רק במצב בחירה, עם מתג "בחירה" שאינו בעיצוב. עם תיבה על כל פריט, בגלילה של `grid-scroll.spec.ts` עם האטת CPU פי 3 כל צעד עשה בערך פי 2 עבודה (בכרטיסים 54-66 מול 37-39 מילישניות לצעד, ובשורות 91-113 מול 40-66), והרבה משימות עברו 150 מילישניות, הסף של CI; בידוד כל פריט ב-stacking context משלו לא עזר. אחרי השינוי, במצב ברירת המחדל הגלילה כמו בלי תיבות בכלל באותו עץ ממוזג, בתוך הרעש של המדידה: עם האטה פי 3, 39-47 מול 36-40 מילישניות לצעד בכרטיסים, ו-55-74 מול 57-61 בשורות (לפני השינוי 54-66 ו-91-113); בלי האטה `grid-scroll.spec.ts` לבד עבר 3 מתוך 3 לפני השינוי ואחריו, וגם `pnpm e2e` המלא עבר. במצב בחירה, שהמשתמש נכנס אליו, התיבות חוזרות, והגלילה כבדה יותר כמו קודם.)
- [x] **T6.09** RED→GREEN: `auto-tag/{topic-frequency,suggest-tags}.ts`. קבלה: fixture של 800 topics מחזיר עד 30 הצעות, כולן מעל הסף. (בוצע 2026-11-03. `topic-frequency` סופר ריפוזיטוריז לכל topic ושפה לפי מפתח התג, כך ששפה ו-topic באותו מפתח הם מונח אחד, בכתיב של השפה. `suggest-tags` מציע מונח של 5 ריפוזיטוריז לפחות, עד 30 הצעות לסבב (הנפוצים קודם, ואז לפי שם), ממפה מונח לתג חי באותו מפתח ומציע אותו רק לריפוזיטוריז שחסר להם, ומדלג על מונח שאינו שם תג תקין (topic של יותר מ-40 תווים). ה-fixture של 800 topics מחזיר 30 הצעות, כולן מעל הסף. הסף והתקרה הם קבועים של D20 שאפשר להעביר כאפשרות (סף של 2 לפחות, תקרה של 30 לכל היותר); מפתח ב-`settings.v1` לא נוסף.)
- [x] **T6.10** RED→GREEN: `auto-tag/AutoTagReview.tsx`. קבלה: אף תג לא נוצר בלי אישור, וההחלה עוברת דרך preview ו-undo. (בוצע 2026-11-03. "הצעת תגים" בפס ה-bulk פותח את `AutoTagReview` על הבחירה: ההצעות של `suggestTags` מול התגים החיים (סף 5 ותקרה 30, D20), עם המקור ומספר הריפוזיטוריז שיקבלו את התג. אפשר לשנות שם, למפות לתג קיים או להשאיר תג חדש, למזג הצעה לתוך אחרת (רמה אחת; הריפוזיטוריז שלה מצטרפים), לאשר או לדחות (`review-state.ts`, פונקציות טהורות). כפתור ה-preview סופר את המאושרות ומושבת כשאין, ולכן שום תג לא נוצר בלי אישור; המאושרות הופכות לתוכנית `autoTag` אחת שעוברת דרך ה-preview, ההחלה וה-undo, עם origin `suggested`.)
- [x] **T6.11** E2E: `tests/e2e/bulk-undo.spec.ts`. קבלה: בחירה, תג, preview, apply ו-undo עוברים. (בוצע 2026-11-03. מול שרת ה-mock: רווח על הכרטיס שבפוקוס בוחר אותו בלי לפתוח אותו, לחיצה ו-Shift-לחיצה מוסיפות טווח, תג דרך הבחירה וה-preview על ארבעה ריפוזיטוריז, ביטול מה-status; אחר כך הסרת כוכב משניים עם "להשאיר כשמור בתוסף" (`DELETE /user/starred`), הם מופיעים ב"שמורים בתוסף", והביטול מסמן אותם שוב (`PUT`). ה-mock מתיר `DELETE` ב-CORS ושומר את הכוכבים שהוסרו עד `PUT`, כך שרשימת הכוכבים והבדיקה של כוכב בודד עוקבות אחרי הכתיבות.)
- [x] **T6.13** RED→GREEN: "להשאיר כשמור בתוסף" ב-unstar (FR-19, D49): בחירה ב-`BulkPreviewDialog` (ברירת מחדל: להשאיר), ו-`bulk-plan` ו-`unstar-runner` שיוצרים `SavedRepo` אחרי `DELETE` מוצלח. קבלה: עם "להשאיר" הריפו מופיע ב"שמורים בתוסף" ולא ב-`gone`; עם "הסרה" – ההתנהגות הקיימת; undo מחזיר את הכוכב ומוחק את ה-`SavedRepo`, ומצב ה-DB זהה. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `bulk-plan` מקבל `keepSaved` ומזהיר `keeps-saved` או `turns-gone`, ו-`unstar-runner` יוצר `SavedRepo` אחרי `DELETE` מוצלח, כך שהריפו נשאר פעיל ב"שמורים בתוסף" ולא ב-`gone` (ריפו בבעלות נשאר בבעלות, בלי `SavedRepo`); עם "הסרה" השורה מאבדת את מקור הכוכב כמו ב-reconcile, וריפו בלי מקור אחר הופך ל-`gone` והנתונים שלו נשמרים; undo מחזיר את הכוכב, את השורה (כולל `starredAt` המקורי, עד שהסנכרון הבא מביא את התאריך החדש של GitHub, A9) ומעביר את ה-`SavedRepo` ל-tombstone, והמצב החי זהה. נשארו הבחירה ב-`BulkPreviewDialog` (ברירת מחדל: להשאיר) והחיווט, עם T6.08.) (בוצע 2026-11-03, חלק ה-UI: `UnstarConfirm` על חלון ה-preview מציג בכותרת ובכפתור את מספר הריפוזיטוריז, "להשאיר אותם שמורים בתוסף" (ברירת המחדל, D49) או "להסיר מהספרייה", את האזהרות של G2 ו-A9 תמיד, ואת הזמן המשוער לפי בקשה אחת בשנייה (ה-bucket המשותף מגיע ב-P7). בלי Starring write הפעולה מושבתת, עם שורה אחת שמסבירה. הריצה (`runUnstar`) רצה ב-`StarRunDialog` עם התקדמות וביטול (abort signal), והדוח מפרט מה בוצע, מה השתנה ב-GitHub ולא נרשם בדפדפן, מה כבר לא היה בכוכב, מה נכשל ולמה, מה לא נוסה ולמה הריצה נעצרה; ה-status מציע ביטול דרך `undoUnstar` באותו חלון.)
- [ ] **T6.12** שער ו-PR. קבלה: ה-PR פתוח – עצירה לסקירה. (2026-11-03: סקירת קוד ללוגיקה של שלב 6 בוצעה: 0 קריטי, 1 גבוה, 4 בינוני ו-6 נמוך. תוקנו: H1 – ריצת unstar נעצרת בכשל הכתיבה המקומית הראשון אחרי `DELETE` מוצלח, והריפו מדווח ברשימה `unrecorded` (כך גם ב-undo אחרי `PUT`); M1 – הסיגנל של המשתמש לא מגיע לבקשת כתיבה, הוא נבדק בין בקשות וגם בזמן ההמתנה, והדוח מסמן `cancelled`; תשובה שאבדה מוכרעת ב-`isRepoStarred`, וכשגם זה נכשל `GET /rate_limit` מבחין בין ריפו ש-GitHub לא מגיע אליו בשמו (מדווח לבד) לבין רשת שנפלה (עצירה); M2 – ריפו שכבר לא בכוכב לא מקבל `DELETE` ולא כתיבה מקומית ומדווח ב-`notStarred`, ורק ריצה אחת או undo אחד בכל פעם, עם המנעול `bulk-stars` (Web Locks, ו-lease ב-storage כשאין); M3 – undo מחיה תגים קודם, ותג שהפעולה יצרה או החייתה מסתיים אחרון ורק כשלא נשארה לו חברות חיה, אחרת `depends`; M4 – רשומת undo היא כותרת ב-`undoLog` ושורות ב-`undoItems` (v5), כך שהוספה והסרה בעלות קבועה, ה-undo קורא וכותב כל טבלה ב-bulk ומחליט בזיכרון, `list()` קורא כותרות בלבד, ובדיקת ביצועים של 10,000 ריפוזיטוריז; L1 – `inspect` הוא חישוב לקריאה בלבד שמחזיר Result, לא לוקח חותמות ומסמן רשומה שצריכה את GitHub; L2 – ה-`PUT` הולך לשם הנוכחי של השורה, 404 או ריפו שלא מגיעים אליו בשמו מדווחים לכל ריפו בלי לעצור, ו-403 עוצר רק כשעוד לא עברה אף כתיבה בריצה או אחרי שלושה ברצף; L3 – ה-settle הופך ל-`gone` שורה שנשארה בלי מקור ובלי שמירה; L4 – topics מותאמים לתגים לפי מפתח שמקפל `-`, `_` ורווח, הקצאות לאותו תג מתמזגות (אזהרת "תג חדש" אחת לכל תג), עד 30 תגים; L5 – תועד שהתקרה השעתית מגיעה עם ה-bucket של P7; L6 – מצב השורה כולל את `seen.starredRunId`, החותמת שלה לכוכב, כך שכוכב שניתן ונלקח שוב ב-github.com מאז משאיר את הריפו בלי undo; ונוספו הבדיקות שחסרו: LWW אחרי undo, `createdAt` באותה מילישנייה, ומקף מול רווח ועברית ב-`suggest-tags`.) (סטייה: הטבלה `undoItems` נוספה ל-v5, שעוד לא שוחררה, ולא לגרסה חדשה; מפתח חדש ב-`storage.local`, ‏`bulk.lock`, משמש את ה-lease של המנעול רק כשאין Web Locks; ריפו ששמו השתנה מדווח לכל ריפו ולא נעקב לפי id, כי הלקוח מסרב להפניות והבריף אפשר זאת.) (2026-11-03: סקירת UI של שלב 6 בוצעה: 0 קריטי, 1 גבוה, 4 בינוני ו-13 נמוך. תוקנו: H1 – ריצת ה-unstar וה-undo שלה, החלון שלהן וה-status של הפעולה האחרונה עברו ל-`BulkRunProvider` במעטפת הדף, ולכן מעבר נתיב (`#/due`, תיקייה, הגדרות, היסטוריה, לחיצה על תזכורת) משאיר על המסך את ההתקדמות, הביטול והדוח, וה-status חוזר עם הספרייה; כשהמעטפת עצמה יורדת הריצה נעצרת לפני הריפו הבא והמנעול `bulk-stars` משתחרר; M1 – `outcomeOfRun` מבחין בין עצירה, ביטול, כשלים ו-`unrecorded`, סופר מה השתנה ב-GitHub, לא אומר "לא השתנה כלום" אחרי כתיבה, ומשאיר את "ביטול הפעולה" כל עוד הרשומה קיימת (`db.undoLog.get`); M2 – הדוח מציג בשם את מה שהשתנה ב-GitHub ולא נרשם, אומר שהוא מחוץ לביטול (ושהסנכרון הבא יוציא אותו מהספרייה אם לא יישמר), ומציע "לשמור אותם בתוסף" בריצה ששומרת או "לרשום אותם כאן" (`recordUnrecorded`, דרך `recordUnstar` או `settleRepo`), וכך הם נכנסים לביטול; ב-undo השמות באים מפריטי הרשומה; M3 – `afterFollowUpWrite` מרענן את התזכורות (התג וההתראה הבאה) ומנקה את ההתראות של הריפוזיטוריז שהשתנו, אחרי עריכה בודדת, אחרי החלה של מעקב ב-bulk ואחרי ה-undo שלה; M4 – `role="status"` קבוע מחוץ לפס עם מספר הנבחרים או "הבחירה נוקתה", טקסט נסתר "בבחירה" שהכפתור של פריט נבחר מצביע עליו (`aria-describedby`, אחד לכל רשימה), ומקשי הבחירה מוצגים בכל מצב בחירה; L1 – מעל 450 האישור אומר שהריצה עלולה להיעצר במגבלה השעתית של GitHub ושאת השאר אפשר להריץ אחר כך; L2 – "ביטול הפעולה" מושבת עד שהביטול מסתיים; L5 – ה-preview נפתח עם הפוקוס על "ביטול"; L9 – שורת הסיכום של הדוח היא `role="status"`; L10 – רווח לחוץ מחליף פעם אחת; L11 – מעבר לתיקייה אחרת (`viewKey`) מתחיל בחירה חדשה; ו-`bulk-undo.spec.ts` פוצל לשתי בדיקות (תיוג, unstar), כל אחת מתוסף נקי. נדחו בגלל מסגרת הזמן: L3, L4, L6, L7, L8, L12, L13 (אופציונלי), ה-`alertdialog` של אישור ה-unstar מ-L5, והפוקוס אחרי לחיצה על תיבת בחירה מ-L10.) (סטייה: ה-status של הפעולה האחרונה משותף עכשיו לכל הדף, ולכן נשאר במעבר בין הספרייה, תיקייה וההיסטוריה ולא מתאפס עם `BulkArea`; שורת מקשי הבחירה עברה מהפס לאזור ה-bulk; "לרשום אותם כאן" מוצע גם בריצת "הסרה" וב-undo, ולא רק "לשמור אותם בתוסף", כי אותה כתיבה מקומית מכניסה אותם לביטול.)

### Phase 7 — הזרקות ל-github.com
- [x] **T7.01** ענף `feat/p7-github-injections`. קבלה: הענף קיים. (סטייה: חצי הלוגיקה של השלב רץ במקביל ב-worktree נפרד, בענף `wip/p7a` שנוצר מ-`wip/p5-merge`; המתאם יוצר את `feat/p7-github-injections` בזמן המיזוג.) (בוצע 2026-11-04. הענף נוצר מ-`feat/p6-bulk-undo-autotag` (שלבים 1–6 עם כל תיקוני הסקירה), ו-`wip/p7-int` מוזג אליו ב-merge אחד; הלוגיקה של שלב 6 נלקחה מ-`feat/p6` בכל מקום, וה-bucket המשותף הוחל עליה מחדש ב-commits נפרדים, בדיקות קודם.)
- [ ] **T7.02** [ידני — עצירה] ללכוד את ה-HTML של שלושת המשטחים כמשתמש מחובר, להחליף את ה-handle ב-`example-user`, להסיר מזהים ולשמור ב-`tests/fixtures/github-dom/`. קבלה: המשתמש מאשר שאין בקבצים מזהים אישיים. (ממתין למשתמש: לכידה כמשתמש מחובר ואישור שאין בקבצים מזהים אישיים. בינתיים ב-`tests/fixtures/github-dom/` לכידות ציבוריות אנונימיות של `stars-tab`, `repos-tab`, `repo-page` ו-`org-repositories`, מצומצמות למבנה, עם `example-user` במקום בעל הדף.) (2026-11-12: בניסיון של המשתמש כמחובר, הפאנל בדף ריפו והסרגל בלשונית הכוכבים היו בדף אבל ברוחב 0: במבנה של משתמש מחובר אין `react-app` סביב הכותרת, והכותרת והרשימה יושבות בשורות flex, שבהן פריט מקבל את גודל התוכן שלו, ומסגרת החלק, שהיא size container, נותנת לו אפס. עכשיו מקום שהקופסה שלו בשורת flex או grid עולה לקופסה הקרובה בזרימת בלוק ונכנס לפניה, אף פעם לא מעבר ל-body (`selectors.ts`, `inBlockFlow`); הפאנל עומד מעל הכותרת, כמו בדף האנונימי, ומיושר איתה. `tests/e2e/logged-in-layout.spec.ts` מצייר מודל סינתטי של שני המבנים ב-Chromium ונכשל על המקום הישן. הלכידה כמשתמש מחובר עדיין ממתינה.)
- [x] **T7.03** RED→GREEN: `inject/page-detect.ts`. קבלה: שלושת המשטחים מזוהים, ונתיבים שמורים ודפי רשימה לא מזוהים כריפו. (בוצע 2026-11-03. דף ריפו הוא בדיוק `/<owner>/<repo>`; תתי-דפים (`/issues`, `/tree/...`) אינם דף ריפו, בהחלטה. הטאבים נחשבים רק לפרופיל של בעל הטוקן (`auth.profile`), בכל סדר של ה-query, ונתיבים שמורים (`/settings`, `/orgs/...` חוץ מ-`/repositories`, `/stars`, `/topics`, `/sponsors` ועוד) לא נחשבים בעלים.)
- [x] **T7.04** RED→GREEN: `inject/selectors.ts` מול ה-fixtures. קבלה: עוגנים לפי `href` נמצאים, ועוגן חסר מחזיר `null` בלי חריגה. (בוצע 2026-11-03. עוגנים לפי `href` מדויק של `/<owner>/<repo>` בתוך כותרת, ונמצאים זהים גם כשכל ה-classes מוסרים; כותרת דף הריפו היא הקישור שבשם (`itemprop="name"` או `strong`), לא לשונית Code. הבדיקות רצות על הלכידות האנונימיות עד T7.02.) (סטייה: נוסף `org-repositories.html`, דף ארגון ציבורי, שלא ברשימת הקבצים.)
- [x] **T7.05** RED→GREEN: `inject/nav-observer.ts`. קבלה: מעבר SPA מדומה מפעיל render אחד. (בוצע 2026-11-03. כל אות ניווט (Turbo, soft-nav, popstate ושינוי DOM) רק מסמן שינוי אפשרי; render אחד רץ אחרי 150ms של שקט, ורק כשה-URL (בלי hash) השתנה.) (2026-11-04, סקירת הקוד H1: גם אות של תוכן חדש (`turbo:render`, `turbo:load`, `soft-nav:end`, `pjax:end`) ו-render שהתיישן (עוגן חסר, או host או עוגן שיצאו מהדף, `mounter.stale()`) מפעילים render של אותו URL, מסוג `content`, עם ההקשר והסיכומים שכבר יש לדף; ניווט מבקש את הסיכומים מחדש (M2), ועוגן חסר מדווח רק אם הוא עדיין חסר בבדיקה החוזרת, 2 שניות אחרי הניווט. render מסוג `content` שמגיע לפני התשובה של `inject/context` לדף חדש מחכה לתשובה הזו, ולא מצייר את הדף החדש עם ההקשר של הקודם.)
- [x] **T7.06** RED→GREEN: handlers ב-background (`annotations/*`, `tags/*`, `folders/list`, `dashboard/open`) עם בדיקת sender. קבלה: הודעה מ-URL שאינו github.com נדחית. (בוצע 2026-11-03. בדיקת השולח מחמירה: `sender.id`, ה-origin `https://github.com` (מפענוח ה-URL כשה-origin חסר), ורק `frameId` 0; בקשה לריפו אחר מהדף נדחית כבדיקת עקביות. ה-handlers משתמשים ב-stores, וחסימת ייבוא auth ב-content script נאכפת גם בבדיקת build על החבילה.) (סטייה: נוספו `annotations/get` – ההערה המלאה רק לריפו שבדף – וההודעות `inject/context`, `inject/hidePage` ו-`inject/diagnostic`, כי ה-content script מדבר רק עם ה-background (3.1).) (סטייה: לפי סקירת האבטחה מ-2026-11-03, `annotations/byFullNames` רק מטאב הכוכבים או הריפוזיטוריז של בעל הטוקן, או מדף ריפו על עצמו (M1); הערה ריקה מ-github.com נדחית (M3); `dashboard/open` מ-github.com רק לרשימת נתיבים קבועה (L4); תקציב לכל לשונית (M3); `https:` ומקור תוסף תואם בבדיקת השולח (L5). ראו 3.2.) (2026-11-08, LOW-3: דף ריפו כבר לא מקבל סיכומים, גם לא על עצמו – הסעיף הוסר מ-`mayReadSummaries`, כי מאז L-3 הדף לא מבקש. ראו 3.2.)
- [x] **T7.07** RED→GREEN: `inject/annotations-client.ts`. קבלה: 30 כרטיסים בעמוד יוצרים בקשה אחת. (בוצע 2026-11-03. כל השמות שנשאלים באותה משימה נשלחים יחד, עד 200 לבקשה; cache לפי שם בלי רישיות, כולל "לא בספרייה"; כשל לא נשמר, ו-`invalidate` אחרי עריכה.)
- [x] **T7.08** RED→GREEN: `inject/mount.ts`, `StarsTabBadges.tsx`, `ReposTabBadges.tsx`, `RepoPagePanel.tsx`, `InjectToolbar.tsx`. קבלה: אין badges כפולים, ותאריך הכוכב מוצג. (2026-11-03: החוזה של ה-UI המוזרק – Shadow root סגור, `isTrusted` לכל כתיבה ולשליפת ההערה והקישורים, `adoptedStyleSheets`, בלי סודות – בסעיף 3.10.) (בוצע 2026-11-03. `mount.ts`: host לכל רכיב ליד עוגן, Shadow root סגור, סגנונות רק דרך `adoptedStyleSheets`, ו-mount אידמפוטנטי לפי מפתח: רינדור חוזר או ניווט SPA לא יוצרים badge כפול, וכרטיס ש-GitHub החליף מקבל host חדש; על ה-host רק סוג הרכיב, בלי מפתח דף ובלי login. `StarsTabBadges` ו-`ReposTabBadges`: תגים, תחילת ההערה, מספר הקישורים, תאריך המעקב ותאריך הכוכב, מבקשה אחת לכל הכרטיסים של הדף. `RepoPagePanel`: סיכום, ו"הצגת הפרטים" (אירוע `isTrusted`) מביאה את ההערה המלאה ואת הקישורים; תג מאוצר התגים או תג חדש, הערה שנשמרת בכפתור "שמירה" או ביציאה מהשדה ולעולם לא ריקה, וקישורים. `InjectToolbar`: הסתרה, פתיחת הלוח, ו"ייבוא מ-<login>" בדף בעלים. ה-content script מבקש `inject/context` בהתחלה ובכל ניווט, ושולח רק את חלקי הפרוטוקול של ה-content script (`inject/content-send.ts`), כדי שהסכמות של מסד הנתונים לא ייכנסו לחבילה.) (סטייה: הפאנל של דף הריפו מוצג אחרי ה-header שבו שם הריפו ולא בעמודת הצד כמו בעיצוב, וה-badge של כרטיס אחרי הכותרת שלו, כי העוגנים לפי סוג אלמנט ולא לפי classes (צעד 2 בשלב). הסרת תג מריפו לא מוצעת בפאנל אלא בלוח, כמו שאר המחיקות.) (2026-11-03, חצי UI שני: בפאנל הפרטים בלוח, מתחת להערה, מוצגת הגרסה שלפני העריכות מ-github.com (`notes/NoteRestore.tsx`, קריאה חיה של `noteVersions`) עם "שחזור הגרסה הזאת" (`restore`); הטקסט שהוחלף הופך לגרסה, כך שאפשר לבטל את השחזור.) (סטייה: לפי סקירת האבטחה של ה-UI, L-3 מ-2026-11-04, הפאנל הסגור כבר לא מציג סיכום, והוא זהה לכל ריפו; התגים, ההערה והקישורים, או "שמירה בתוסף" לריפו שלא בספרייה, מופיעים רק אחרי "הצגת הפרטים". 2026-11-08.)
- [x] **T7.09** RED→GREEN: `inject/inject-settings.ts` ו-`settings/Diagnostics.tsx`. קבלה: "הסתר" מסיר את כל ה-UI מיד, ועוגן חסר מופיע באבחון. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `inject/inject-settings.ts` עם מתג גלובלי, מתג לכל משטח ו"הסתר" לכל עמוד לפי מפתח הדף (עד 200), ורשומות אבחון ממוספרות בלי URL (עד 20); ה-background מסתיר רק את הדף של השולח. `Diagnostics.tsx` והסרת ה-UI המוזרק – בחצי ה-UI.) (סטייה: המתגים נשמרים במפתח נפרד `inject.v1` ולא בתוך `settings.v1`, כדי לא לגעת ברשומת ההגדרות של הלוח בזמן העבודה המקבילה.) (סטייה: לפי סקירת האבטחה L3 מ-2026-11-03, `inject/context` מחזיר `enabled`, `surfaces` ו-`hiddenHere` של הדף השולח בלבד, לא את רשימת הדפים המוסתרים, ו-`inject/hidePage` מקבל את `pageKey` של הדף שהוצג ונדחה אם הדף השתנה.) (בוצע 2026-11-03. `settings/Diagnostics.tsx` מציג כל עוגן חסר לפי משטח, עם מספר הפעמים והפעם האחרונה, וכפתור ניקוי; `settings/InjectionSettings.tsx` מוסיף לדף ההגדרות מתג גלובלי, מתג לכל משטח ומספר הדפים המוסתרים. "הסתר" שולח את `pageKey` של הדף שהוצג ומסיר מיד את כל ה-UI המוזרק.) (סטייה: אחרי "הסתר" נשאר בדף כפתור קטן אחד, "הצגת Repo Organizer", לפי הערה 5 בעיצוב (GitHubInject), כדי שאפשר יהיה להחזיר את הדף בלי להיכנס להגדרות; כל השאר יוצא מיד, גם אחרי רענון.)
- [x] **T7.10** `src/entrypoints/github.content/index.ts` עם `matches: ['https://github.com/*']`. קבלה: build לשלושת הדפדפנים, וה-manifest כולל את ה-content script. (בוצע 2026-11-03. ה-content script רץ ב-`https://github.com/*` ומפעיל router שעדיין לא מרכיב שום UI; ה-manifest של שלושת הדפדפנים כולל אותו, וההנחות ב-`scripts/manifest-expectations.ts` מעודכנות. בדיקת build חדשה מוודאת שבחבילת ה-content script אין מפתחות auth, מפתח הסתרה או כותרת Authorization.) (2026-11-03, סקירת אבטחה: `exclude_matches` לדפי ההגדרות, ההתחברות, ה-session ואיפוס הסיסמה (L7); בדיקת import-closure מהכניסה של ה-content script (L2).)
- [x] **T7.11** E2E: `tests/e2e/injections.spec.ts`, עם `context.route('https://github.com/**')` שמגיש את ה-fixtures. קבלה: badges מופיעים בשלושת המשטחים. (בוצע 2026-11-03. ה-fixtures מוגשים דרך `context.route` עם שמות של ריפוזיטוריז מספריית ה-mock; badges בטאב הכוכבים ובטאב הריפוזיטוריז והפאנל בדף ריפו; עוגן חסר משאיר את הדף כמו שהוא ומופיע באבחון; "הסתר" מסיר הכול מיד, גם אחרי רענון, ו"הצגה" מחזירה. הלחיצות בתוך ה-Shadow root הסגור הן לחיצות עכבר אמיתיות במיקום שנקרא דרך CDP, כך שהאירוע `isTrusted`.)
- [ ] **T7.12** `.github/workflows/dom-drift.yml`: שבועי, על דפים ציבוריים, לא חוסם. קבלה: הרצה ב-`workflow_dispatch` עוברת. (2026-11-03: `.github/workflows/dom-drift.yml` נוסף: פעם בשבוע וב-`workflow_dispatch`, עבודה קצרה אחת ב-Linux, actions מוצמדים ל-SHA כמו ב-`ci.yml`, `continue-on-error`, ולא רץ על PR או push. הוא מוריד בלי טוקן ארבעה דפים ציבוריים ומריץ עליהם את `tests/drift/dom-drift.test.ts`, שבהרצה הרגילה בודק את אותם עוגנים ואת ה-attributes של מצב הצבע על ה-fixtures.) (ממתין למשתמש: push והרצה ב-`workflow_dispatch`; מהמכונה לא נשלחו בקשות ל-github.com.)
- [x] **T7.15** RED→GREEN: `linkCount` בתשובה של `annotations/byFullNames`, ו-chip עם מספר ב-`StarsTabBadges.tsx` וב-`ReposTabBadges.tsx`. קבלה: השורות מציגות רק את המספר; בתשובה אין URL ואין כותרת; 30 כרטיסים בעמוד עדיין יוצרים בקשה אחת. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `linkCount` בתשובה של `annotations/byFullNames`, בלי URL ובלי כותרת (הסכמה לא מאפשרת אותם), ו-30 כרטיסים עדיין בקשה אחת. ה-chip ב-`StarsTabBadges.tsx` וב-`ReposTabBadges.tsx` – בחצי ה-UI.) (בוצע 2026-11-03. ה-chip עם מספר הקישורים מופיע בשני הטאבים, בלי URL ובלי כותרת, ו-30 כרטיסים עדיין יוצרים בקשה אחת.)
- [x] **T7.16** RED→GREEN: handlers ב-background ל-`links/listByOwner`, `links/add`, `links/update` ו-`links/remove` (`links/link-handlers.ts`), ו-`inject/RepoPageLinks.tsx` בפאנל של דף הריפו (רשימה, הוספה, עריכת כותרת והסרה). קבלה: content script מקבל ומשנה רק קישורים של הריפו שבדף (`sender.url` מול `fullName`); בקשה לריפו אחר, או מ-sender זר, נדחית; URL אסור נדחה ב-background גם כשה-UI נעקף; הקישורים נפתחים בלשונית חדשה עם `rel="noopener noreferrer"`. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `links/link-handlers.ts`: רק קישורים של הריפו שבדף, גם לפי id; sender זר נדחה; URL אסור (`javascript:`, `data:`, `file:`, `chrome:`, credentials) נדחה ב-background. `RepoPageLinks.tsx` – בחצי ה-UI.) (סטייה: לפי סקירת האבטחה M1 ו-M3 מ-2026-11-03, `links/listByOwner`, `links/add` ו-`links/update` מחזירים host וכותרת, לא URL; `links/open` פותח את הקישור מה-background בלשונית חדשה, בלי opener ובלי referrer מ-github.com; `links/remove` הוסרה מה-content script, וההסרה בלוח.) (בוצע 2026-11-03. `inject/RepoPageLinks.tsx`: רשימה לפי host וכותרת, הוספה ועריכת כותרת מאירוע `isTrusted` בלבד, פתיחה דרך `links/open`, והסרה דרך כפתור שפותח את הריפו בלוח.)
- [x] **T7.17** RED→GREEN: `src/entrypoints/popup/` (`Popup.tsx`), `links/capture.ts` (ה-handler של `capture/activeTab`) ו-`links/CaptureForm.tsx`: שמירת הלשונית הפעילה לריפו אחד או יותר או לתיקייה, ופתיחת הלוח. קבלה: ה-URL והכותרת מגיעים רק דרך `capture/activeTab`, ורק תחת ההענקה של `activeTab`; לשונית עם scheme אסור (`chrome:`, `about:`, `file:`) מציגה הסבר ולא נשמרת; בדף ריפו מהקורפוס ב-github.com הריפו כבר מסומן; בורר התיקיות הוא `FolderTreePicker`; `capture/activeTab` מ-content script נדחית; ה-manifest כולל `activeTab` ו-`action.default_popup`, וה-handler של `action.onClicked` הוסר; ה-popup מוצג בערכת הנושא שנבחרה (D51). (חלקית 2026-11-03: חלק הלוגיקה בוצע – `links/capture.ts` עם ה-handler של `capture/activeTab` (רק מדפי התוסף; `capture.pending` קודם, ואחריו הלשונית הפעילה בחלון האחרון שבפוקוס; בלי הענקה אין URL; scheme אסור נדחה), וההרשאה `activeTab` ב-manifest. `Popup.tsx`, `CaptureForm.tsx`, `action.default_popup` והסרת ה-handler של `action.onClicked` – בחצי ה-UI.) (2026-11-03, סקירת אבטחה M2 ו-L10: חלקים שנראים כמו סוד יוצאים מה-URL שנלכד, והתשובה מסמנת `stripped`; הטופס מציג את ה-URL המדויק ואת המקור.) (בוצע 2026-11-03. `links/CaptureForm.tsx` משותף ל-popup ולנתיב `#/capture`: ה-URL המדויק כטקסט ולא כקישור, המקור ("מתפריט ההקשר" או "הטאב הפעיל") והערה כשחלקים דמויי סוד הוצאו; שם הקישור ניתן לשינוי; היעדים הם ריפוזיטוריז מהספרייה (חיפוש לפי `owner/name`) ותיקיות ב-`FolderTreePicker`, כמה מכל סוג; ריפו מהספרייה שהדף שלו ב-github.com נלכד מסומן מראש; קישור אחד לכל יעד דרך `link-store`, הודעה ליעד שדחה, ו"ביטול" שמסיר את מה שנוסף. `capture/activeTab` נשלחת פעם אחת לכל דף, כי הקריאה הראשונה מוחקת את `capture.pending`. `src/entrypoints/popup/` (`popup.html` ו-`Popup.tsx`, והלוגיקה ב-`features/links/PopupApp.tsx`): 400px, השפה וערכת הנושא מההגדרות (D51), ו"פתיחת הלוח"; ה-listener של `action.onClicked` הוסר מ-`background.ts`, וה-manifest של שלושת הדפדפנים כולל `action.default_popup`, שנבדק ב-`check:build` (`scripts/manifest-expectations.ts`).) (סטייה: ברשימת ברירת המחדל של ה-popup מופיעים הריפוזיטוריז שסומנו בכוכב או נשמרו לאחרונה, ולא "שפתחתם לאחרונה" כמו בעיצוב, כי התוסף לא רושם אילו ריפוזיטוריז נפתחו. ה-`<title>` של `popup.html` הוא `__MSG_actionTitle__`, כי WXT לוקח ממנו את `default_title` של הפעולה, והדף נותן לעצמו שם בזמן ריצה.)
- [x] **T7.18** RED→GREEN: `links/context-menu.ts`: הפריט "שמירה כקישור לריפו…" (en/he) על `page` ועל `link`, שנרשם באופן אידמפוטנטי (`removeAll` ואז `create`) ב-`runtime.onInstalled` וב-`runtime.onStartup`. לחיצה שומרת `capture.pending` ופותחת את `dashboard.html#/capture`. קבלה: בלחיצה על קישור נשמר `linkUrl`, ובלחיצה על דף – `pageUrl` ו-`tab.title`; `capture.pending` נמחק בקריאה הראשונה או אחרי 2 דקות; URL אסור לא נשמר; הלשונית של `#/capture` נסגרת אחרי השמירה; ה-manifest כולל `contextMenus`, ואין `tabs` ואין host permissions חדשות. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `links/context-menu.ts`: רישום אידמפוטנטי ב-`onInstalled` וב-`onStartup` בשפת התוסף, `linkUrl` מול `pageUrl` ו-`tab.title`, `capture.pending` שנמחק בקריאה הראשונה או אחרי 2 דקות, URL אסור לא נשמר, ופתיחת `#/capture`; ה-manifest כולל `contextMenus`, בלי `tabs` ובלי host חדש. סגירת הלשונית של `#/capture` אחרי השמירה – בחצי ה-UI.) (סטייה: לפי סקירת האבטחה M2 מ-2026-11-03, `capture.pending` נשמר ב-`storage.session`, ורק בדפדפן בלי `storage.session` – ב-`storage.local` עם ניקוי בכל הפעלה ועדכון; `expiresAt` רחוק מ-2 דקות נדחה. T7.19 זורע אותו ב-`chrome.storage.session`.) (בוצע 2026-11-03. הנתיב `#/capture` בלוח מציג את `CaptureForm` עם `capture.pending`; כשאין פריט ממתין מוצג הסבר מה לעשות במקום שגיאת scheme; אחרי שמירה שכל היעדים קיבלו, הלשונית נסגרת (`tabs.remove` של הלשונית עצמה, בלי הרשאת `tabs`).) (סטייה: כשתפריט ההקשר העביר לשונית לוח פתוחה ל-`#/capture` (`openDashboard` מביא לשונית קיימת לחזית), סגירה הייתה סוגרת את הלוח של המשתמש, ולכן לשונית עם היסטוריה חוזרת לנתיב הקודם במקום להיסגר. שמירה חלקית לא סוגרת, כדי שההודעה על היעד שדחה תיקרא.) (עודכן 2026-11-12: רישום תפריט ההקשר save-as-link רץ אחד אחרי השני, כי onInstalled ו-onStartup יכולים לרוץ באותה הפעלה, ושני רישומים חופפים מחקו לפני שאחד יצר, כך שה-create השני נכשל ב-duplicate id שאיש לא קרא. עכשיו create ממתין ל-callback שלו עם מגבלת זמן, קורא את runtime.lastError, וכשל נרשם כאזהרה ב-logger.)
- [x] **T7.19** E2E: `tests/e2e/link-capture.spec.ts`: זריעת `capture.pending` דרך `serviceWorker.evaluate()`, פתיחת `popup.html` כדף, בחירת ריפו ושמירה, ובדיקה שהקישור מופיע בלוח, כמספר בטאב הכוכבים וברשימה בדף הריפו (fixtures דרך `context.route`). קבלה: עובר ב-Chromium [הנחה — לאימות: A39]. (בוצע 2026-11-03. `tests/e2e/link-capture.spec.ts`: `capture.pending` נזרע ב-`chrome.storage.session` דרך `serviceWorker.evaluate()` עם URL שיש בו חלק דמוי טוקן; `popup.html` נפתח כדף ומציג את הכתובת בלי החלק הזה, את המקור ואת ההערה; אחרי הקריאה הראשונה הפריט נמחק; בחירת ריפו ושמירה, והקישור מופיע בפרטי הריפו בנתיב `#/repo/<owner>/<name>` של הלוח. עובר ב-Chromium.) (סטייה: הבדיקה לא בודקת את המספר בטאב הכוכבים ואת הרשימה בדף הריפו ב-github.com; הם מכוסים בבדיקות היחידה של חצי ה-UI הראשון (`badges.test.tsx`, `RepoPagePanel.test.tsx`).)
- [ ] **T7.20** [ידני] עדכון של חבילה ארוזה מ-build בלי `activeTab` ו-`contextMenus` ל-build איתן, ב-Chrome, ב-Edge וב-Firefox, ואחר כך שמירה אמיתית מהאייקון ומתפריט ההקשר (מסמך Drive וצ'אט AI). קבלה: לא הופיעה אזהרת הרשאות והתוסף לא הושבת (A36); ה-URL והכותרת נקראו אחרי הלחיצה (A37, A38). אחרת – מתועד, ומיטיגציית R22 מופעלת. (ממתין למשתמש: עדכון חבילה ארוזה ושמירה אמיתית בשלושת הדפדפנים.) (2026-11-03, סקירת אבטחה L7: ה-content script על github.com מביא בעצמו אזהרה בעדכון מ-build שלפני P7, ולכן הבדיקה משווה שני builds שנבדלים רק ב-`activeTab` וב-`contextMenus`; ראו 3.9.)
- [x] **T7.21** RED→GREEN: דפי בעלים ב-`inject/page-detect.ts` (`github.com/<owner>`, `?tab=repositories`, `/orgs/<org>/repositories`), `github-api/owner-repos-api.ts` (`GET /users/{owner}` לסוג, ואז `GET /orgs/{org}/repos` או `GET /users/{user}/repos`, עם Link pagination ו-Zod) וה-handler של `owner/listRepos`. קבלה: הפרופיל של המשתמש עצמו, דף ריפו ונתיבים שמורים (`/settings`, `/orgs/<org>/people`, `/topics`, `/sponsors` וכו') לא מזוהים כדף בעלים; 250 ריפוזיטוריז = 3 בקשות רשימה; login לא תקין נדחה לפני כל בקשה; `owner/listRepos` מדף של בעלים אחר, או מ-sender זר, נדחה; בתשובה רק השדות שה-picker מציג, עם סימון "כבר בכוכב" ו"כבר שמור". (בוצע 2026-11-03. `owner/listRepos` מקבל `{ login, page }` ומחזיר עד 100 שורות לעמוד עם `hasNext`, רק מהדף של אותו בעלים (לא מהפרופיל של בעל הטוקן); הסוג נקבע ב-`GET /users/{owner}` בכל קריאה, ארגון מפרט `type=public` ומשתמש `type=owner`, וה-URL של העמוד הבא לעולם לא בא מהדף. 250 ריפוזיטוריז = 3 בקשות רשימה.) (סטייה: לפי סקירת האבטחה מ-2026-11-03, סוג הבעלים נשמר בזיכרון שעה במקום בקשה בכל קריאה (M3); ה-login שחוזר מ-GitHub חייב לעבור את כלל ה-login ולהתאים למבוקש (L6); `owner/listRepos` מתקבלת גם מדפי התוסף, ובדיקת דף הבעלים חלה רק על ה-content script.)
- [x] **T7.22** RED→GREEN: `owners/OwnerPicker.tsx` ב-Shadow root, שנפתח מכפתור ב-`InjectToolbar`: רשימה וירטואלית, forks ו-archived מוסתרים עם מתג ומונה גלוי, תיבת סימון לכל שורה, תיקיית יעד (`FolderTreePicker`; ברירת מחדל: תיקייה חדשה בשם הבעלים), ובחירה בין כוכב לשמירה – ברירת מחדל גלובלית ועקיפה לכל שורה. קבלה: ברירת המחדל היא שמירה בלבד (D45); בלי Starring write כל השורות בשמירה בלבד, עם הסבר בשורה אחת והפניה לשלב ההרשאות; שורות שכבר בכוכב או שמורות מסומנות ומושבתות; 500 שורות נגללות בלי האטה; הכול עובד מהמקלדת, ב-RTL וב-LTR. (סטייה: מ-2026-11-03 ה-picker עובר ללוח, בנתיב `#/owner-import/<login>`, והכפתור המוזרק רק פותח אותו דרך `dashboard/open` (החלטת T7.23 וסקירת האבטחה M3).) (בוצע 2026-11-03. `owners/OwnerImportRoute.tsx` בנתיב `#/owner-import/<login>` של הלוח (login לא תקין נדחה לפני כל בקשה): השורות מ-`owner/listRepos`, עד 5 עמודים (500 שורות); forks ו-archived מוסתרים מאחורי מתג עם מונה (`visibleRows`); שורות שכבר בכוכב או שמורות מסומנות ומושבתות; מצב לכל השורות (שמירה בתוסף כברירת מחדל, D45) ועקיפה לכל שורה; בלי Starring write (`canWriteStars` מהתשובה) שמירה בלבד, עם הסבר בשורה אחת והפניה להחלפת הטוקן; תיקייה חדשה בשם הבעלים (D47) כברירת מחדל, ואפשר לכבות אותה; `owner/import` ב-`preview` (`owners/ImportPreview.tsx`) ואז `start`; התקדמות דרך `owner/importStatus` כל 1.5 שניות בזמן ריצה, המתנה ("ממתינים לתקציב הכתיבה" עם `nextWriteAt`) או undo, עם `estimatedDoneAt`; undo דרך `owner/undoImport` רק כש-`canUndo`, ואחרת ההודעה של `undoBlockedBy`; ייבוא קודם של אותו בעלים שלא בוטל מוצג קודם, עם ה-undo שלו. הכול מהמקלדת, בעברית ובאנגלית.) (סטייה: תיקיית יעד אחת לכל הייבוא, התיקייה החדשה בשם הבעלים או בלי תיקייה, ולא `FolderTreePicker` לכל שורה, לפי התדריך של החצי הזה; רשימה רגילה ולא וירטואלית, כי ייבוא אחד מוגבל ל-500 שורות.) (2026-11-03: שער השלב המלא, `pnpm test:coverage`, `pnpm build:all` ו-`pnpm e2e`, לא הורץ על הענף בחצי ה-UI השני, כי המקום הפנוי בדיסק C: ירד מתחת ל-2 GB; הורצו בדיקות Vitest לכל מודול חדש, `pnpm typecheck`, `pnpm build` של Chrome עם `check:build`, ו-`link-capture.spec.ts`.) (סטייה: לפי סקירת האבטחה של ה-UI, L-4 מ-2026-11-04, ולפי סקירת הקוד L5, הנתיב טוען בפתיחה רק את עמוד 1, וכל עמוד נוסף, עד 5, אחרי לחיצה על "טעינת ריפוזיטוריז נוספים"; כל עוד ל-GitHub יש עוד המונה אומר "ברשימה עד עכשיו", ואחרי חמישה עמודים "הרשימה נעצרת ב-500". 2026-11-08.)
- [x] **T7.23** RED→GREEN: `owners/{import-plan,import-runner,undo-import,import-batch-store}.ts`, `owners/ImportPreview.tsx`, `github-api/write-throttle.ts` (ה-bucket המשותף, `throttle.writes`) וה-handlers של `owner/import`, `owner/importStatus` ו-`owner/undoImport`. קבלה: ה-preview מציג כמה יסומנו בכוכב, כמה יישמרו ואילו תיקיות ייווצרו, ושום דבר לא נכתב לפני האישור; כתיבות הכוכב לא חורגות מ-60 לדקה ו-450 לשעה, גם יחד עם unstar ו-Lists, וממשיכות אחרי הריגה מדומה (`import:resume`); 403 משני גורם להמתנה; ה-`unstar-runner` של P6 עובר ל-bucket המשותף; undo מסיר את הכוכבים והשמירות שה-batch הוסיף ואת החברויות בתיקיות, ומוחק את התיקיות שיצר רק אם הן ריקות; undo זמין רק כשאין פריטים ממתינים; שום ריפו לא מתויק לפי topics או שפה. (בוצע 2026-11-03. ה-bucket המשותף: `github-api/write-budget.ts` (פונקציות טהורות) ו-`github-api/write-throttle.ts` – אחת לשנייה, 60 בכל דקה ו-450 בכל שעה (ברירת המחדל הזמנית של G3), במצב שנשמר ב-`storage.local` (`throttle.writes`) ושורד הפעלה מחדש, תחת נעילה בין הקשרים (Web Locks `github-writes`, אחרת lease ב-`throttle.lock`; ל-`corpus/sync-lock.ts` נוסף מפתח lease משלו); 403 משני משהה את כל הכותבים לפי `retry-after`, אבל לפחות 1, 2 ואז 4 דקות, ו-rate limit ראשי עד ה-reset, וכתיבה לא חוזרת במקום אחרי מגבלה משנית (`storedWriteClient`). ה-`unstar-runner` של P6 עבר אליו: הלולאה והרישום המקומי נשארו, והקוצב הוחלף ב-`acquire` מוזרק (ברירת המחדל: slot מה-bucket, שה-signal מסיים) וב-client שמדווח ל-bucket כל PUT ו-DELETE (`reportingWrites`). `owners/import-plan.ts` (טהור: כוכב, שמירה או דילוג לכל ריפו, עם התיקייה; בלי Starring write כוכב הופך לשמירה; התיקייה בשם הבעלים נוצרת רק באישור, ותיקייה קיימת ברמה העליונה באותו שם נלקחת במקומה; שום ריפו לא מתויק לפי topics או שפה), `import-batch-store.ts` (האישור בטרנזקציה אחת: התיקייה, ה-`ImportBatch` והשמירות עם השורות והחברויות שלהן; לכוכב לא נכתב דבר מקומית עד ש-GitHub סימן אותו), `import-runner.ts` (כוכב אחד לכל slot, המתנה במקום של עד 10 שניות ואחרת `import:resume`; 401, או 403 בלי הרשאה, מכשילים את השאר כדי שאפשר יהיה לבטל), `undo-import.ts` (השמירות והחברויות מיד, הכוכבים דרך ה-bucket, ומחיקת התיקייה שנוצרה רק כשהיא ריקה; undo רק בלי פריטים ממתינים; ביטול באמצע נשמר ב-`import.undo`), `import-scheduler.ts` (ה-alarm `import:resume` כל דקה או ב-slot הבא, ונעילה `owner-import`, אחרת lease ב-`import.lock`), `import-status.ts`, `picker-rows.ts` (forks ו-archived מוסתרים עם מונים, D46), ו-`import-handlers.ts` עם `owner/import` (`preview` או `start`), `owner/importStatus` ו-`owner/undoImport`, רשומים ב-`background.ts`. בדיקות msw: ארגון מול משתמש, כשל חלקי, 403 משני שגורם להמתנה, המשך אחרי הריגה מדומה, ו-undo שלא משאיר כוכבים חדשים, שמירות חדשות או את התיקייה שנוצרה.) (סטייה: ה-bucket שומר את זמני הכתיבות של השעה האחרונה ובודק כל מגבלה בחלון נע, ולא token bucket מתמלא, כי bucket מתמלא של 450 מאפשר עד 900 כתיבות בשעה הראשונה. `ImportPreview.tsx` עובר לחצי ה-UI יחד עם `OwnerPicker` (T7.22), כי החצי הזה לא בונה רכיבי React; ה-preview מקבל את הנתונים מ-`owner/import` במצב `preview`. לפי ממצא M3 של סקירת האבטחה, `owner/import`, `owner/importStatus` ו-`owner/undoImport` מתקבלות רק מדפי התוסף ולא מה-content script, בניגוד ל-3.2: renderer פרוץ של github.com יכול לשלוח כל הודעה של ה-content script, ולכן האישור הסופי יהיה בנתיב בלוח (למשל `#/owner-import?login=<login>`) שהכפתור המוזרק פותח דרך `dashboard/open`. undo של batch רץ רק במכשיר שיצר אותו, כי גם ה-unstar שלו ממתין ל-bucket ול-alarm של המכשיר הזה. לתשובה של `owner/listRepos` נוסף `canWriteStars`, כדי שה-picker יציג שמירה בלבד בלי Starring write. מפתחות חדשים ב-`storage.local`: `throttle.lock`, `import.lock` ו-`import.undo`.) (עודכן 2026-11-04 במיזוג עם שלב 6 הסופי: ה-unstar של הלוח וה-undo שלו עוברים דרך ה-bucket המשותף (ה-runner המתוקן של שלב 6, עם `throttle` ו-`acquire`), ונשלחים דרך לקוח הכתיבה `storedWriteClient`, שלא מנסה שוב secondary limit במקום; ה-runner עוטף אותו ב-`reportingWrites` פעם אחת. גם "סימון בכוכב ב-GitHub" של ריפו שמור (`starSavedRepo`) לוקח slot מה-bucket ומדווח לו את התשובה. לחיצה ממתינה ל-slot לכל היותר 10 שניות (`STAR_MAX_WAIT_MS`); slot רחוק יותר (bucket מושהה, או המכסה השעתית אחרי ייבוא) לא שולח כלום ומחזיר `errors.saved.writesBusy` עם השעה לנסות שוב. ל-`GitHubAccess` של הלוח נוספו `write` ו-`throttle` (בבדיקות: bucket על שעון משלו). הערכת הזמן ב-preview של unstar עדיין "אחת לשנייה", בלי המכסה השעתית.) (עודכן 2026-11-04: הערכת הזמן באישור ה-unstar נלקחת עכשיו מה-bucket המשותף ובשעון שלו (`estimateWaitMs` ב-`write-throttle.ts`, והמשך ב-`shared/time/duration.ts`), כך שהשהיה או הכוכבים של ייבוא מאריכים אותה, והטקסט מציין את התקציב: אחת לשנייה, 60 לדקה ו-450 לשעה; מעל 450 הריצה ממתינה לתקציב השעתי, ולכן צריך להשאיר את הדף פתוח. גם `errors.bulk.needsGitHub`, `bulk.run.working` ו-`history.github` מציינים את התקציב המשותף, באנגלית ובעברית. ה-`acquire` המוזרק של ה-`unstar-runner` הוסר, כי אף קורא לא העביר אותו.) (סטייה: התדריך הצביע על `bulk/plan-text.ts`, אבל הערכת הזמן נמצאת ב-`bulk/UnstarConfirm.tsx` ובמפתח `bulk.unstar.estimate`, ושם היא תוקנה; ל-`WriteThrottle` נוספה `estimateWaitMs`, כי שעון הדף (`useNow`, בצעדים של 30 שניות) לא מתאים לחישוב של משך קצר.) (עודכן 2026-11-12: כשקיימת תיקייה חיה ברמה העליונה בשם הבעלים, תיבת הסימון אומרת "להכניס אותם לתיקייה הקיימת {login}" (קריאה חיה ב-use-owner-folder.ts, לפי אותו כלל כמו התוכנית, existingOwnerFolder), וה-preview מקבל reuseFolder ואומר "הם יתווספו לתיקייה הקיימת: {name}."; "לא תיווצר תיקייה." נשאר רק כששום ריפו לא הולך לתיקיית הבעלים.)
- [x] **T7.24** RED→GREEN: `inject/RepoPageSaved.tsx` ו-`saved/saved-handlers.ts` (`saved/add`, `saved/remove`): בדף של ריפו שמור – סימן "שמור בתוסף", ובדף של ריפו שלא בקורפוס – כפתור "שמירה בתוסף". קבלה: ריפו שמור לא מקבל badge בטאב הכוכבים; בדף של ריפו שמור מוצגים התגים, ההערה והקישורים שלו; `saved/*` לריפו שאינו הריפו שבדף נדחה. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `saved/saved-handlers.ts`: `saved/add` שומר את הריפו שבדף אחרי חיפוש ב-GitHub לפי שם (או מדווח שהוא כבר בספרייה), `saved/remove` מסיים את השמירה, ובקשה לריפו אחר נדחית. `RepoPageSaved.tsx` והסימון בדף – בחצי ה-UI.) (סטייה: לפי סקירת האבטחה M3 מ-2026-11-03, `saved/remove` הוסרה מה-content script; ביטול שמירה בלוח, דרך `#/repo/<owner>/<name>`.) (בוצע 2026-11-03. `inject/RepoPageSaved.tsx`: הסימן "שמור בתוסף" בפאנל, וכפתור "שמירה בתוסף" (`saved/add`, מאירוע `isTrusted`) בדף של ריפו שלא בספרייה; ביטול השמירה דרך הלוח. ריפו שרק שמור לא מקבל badge בטאב הכוכבים.) (2026-11-03, חצי UI שני: הנתיב `#/repo/<owner>/<name>` בלוח פותח את הספרייה עם פרטי הריפו (התאמה לפי שם בלי רישיות, פעם אחת לכל נתיב), וריפו שלא בספרייה מקבל "לא נמצא בספרייה" עם "שמירה בתוסף" (`saved/RepoMissing.tsx`, דרך `save-by-name`). כלל הנתיב של ה-hash (`search/query-state.ts`) מקבל עכשיו נקודות ועד 199 תווים, כי בשמות של GitHub יש נקודות.)
- [x] **T7.25** E2E: `tests/e2e/owner-import.spec.ts`: דף ארגון (fixture דרך `context.route`) ושרת mock עם forks ו-archived; בחירה, שורה אחת בכוכב והשאר בשמירה לתיקייה חדשה בשם הבעלים, preview, אישור ו-undo. קבלה: עובר ב-Chromium; אחרי ה-undo אין כוכבים חדשים ואין שמירות חדשות, והתיקייה שנוצרה נמחקה. (2026-11-03: נתיבי ה-mock נוספו: הארגון `example-team` עם forks ו-archived ב-`GET /users/{owner}` וב-`GET /orgs/{org}/repos`, ו-`DELETE` ב-CORS בשביל ה-unstar של ה-undo. ה-spec עצמו לא נכתב, כי העבודה נעצרה כשהמקום הפנוי בדיסק C: ירד מתחת ל-2 GB.) (בוצע 2026-11-04. הכפתור "Import from example-team" בסרגל המוזרק של `/orgs/example-team/repositories` (ה-fixture `org-repositories` דרך `context.route`, לחיצה אמינה דרך `closed-shadow.ts`) מעביר את לשונית הלוח הפתוחה ל-`#/owner-import/example-team`. מתוך 10 ריפוזיטוריז, 4 forks ו-archived מוסתרים עם המונה; שש השורות נבחרות, אחת בכוכב והשאר בשמירה, לתיקייה החדשה `example-team`; ה-preview מציג כוכב אחד, חמש שמירות והתיקייה, ולפני האישור לא נשלח `PUT`. ההתקדמות מגיעה ל"הייבוא הסתיים" עם `PUT` אחד, ובספרייה 10 ריפוזיטוריז, התיקייה וחמישה ב"שמורים בתוסף". הנתיב שנפתח שוב מציג את הייבוא עם ה-undo, ואחריו נשלח `DELETE` לכוכב, ב-mock אין כוכבים חדשים, והספרייה חוזרת ל-4 בלי התיקייה ובלי שמירות. ה-mock עוקב עכשיו גם אחרי כוכבים ש-`PUT` הוסיף (`starsAdded`), ורשימת הכוכבים ובדיקת כוכב בודד עונות לפיהם; עזרי ה-fixtures של github.com עברו ל-`tests/e2e/github-pages.ts`.)
- [ ] **T7.26** [ידני] ייבוא אמיתי מדף של ארגון ציבורי עם עשרות ריפוזיטוריז, forks ו-archived, ושמירה בתוסף מהדף של ריפו אחד. קבלה: הרשימה ב-picker תואמת את הריפוזיטוריז הציבוריים של הארגון, ו-forks ו-archived מוסתרים עם מונה (A40); רענון השמורים מדווח `rateLimit { cost }` נמוך (A41); ה-undo מנקה הכול. (ממתין למשתמש: ייבוא אמיתי מארגון ציבורי, אחרי T7.23.)
- [x] **T7.27** RED→GREEN: הווריאנט "השקט" של ה-UI המוזרק (D53) ו-`inject/github-color-mode.ts`: קווים דקים של 1px בצבע ניטרלי, תגים קטנים, בלי מסגרות כבדות, וסימן ריבועי קטן על כל רכיב שלנו; מצב הצבע לפי ה-attributes ש-GitHub מציבה על `<html>`, ולא לפי הגדרת הערכה של התוסף; הגופן של GitHub, בלי `web_accessible_resources`; `lang` ו-`dir` לפי שפת התוסף, על ה-Shadow root בלבד. קבלה: fixtures של `<html>` במצב בהיר, כהה ו-auto (נלכדים ידנית, כמו ב-T7.02) מזוהים נכון; ב-auto המצב עוקב אחרי `prefers-color-scheme`; שינוי מצב ב-GitHub בזמן ריצה מתעדכן בלי רענון; כשה-attributes חסרים – fallback ל-`prefers-color-scheme` ורשומה באבחון [הנחה — לאימות: A42]; ה-workflow של DOM drift בודק שה-attributes קיימים; הכיוון של הדף של GitHub לא משתנה. (חלקית 2026-11-03: חלק הלוגיקה בוצע – `inject/github-color-mode.ts`: בהיר וכהה לפי `data-color-mode`, auto לפי `prefers-color-scheme`, שינוי בזמן ריצה בלי רענון, ו-fallback עם דיווח אבחון חד-פעמי; fixtures של `<html>` (`color-mode-{light,dark,auto}.html`) נכתבו מהלכידה האנונימית עד ללכידה הידנית. הווריאנט השקט, הגופן, `lang` ו-`dir` על ה-Shadow root ובדיקת ה-attributes ב-DOM drift – בחצי ה-UI וב-T7.12.) (בוצע 2026-11-03. `inject/inject-styles.ts`: קווים של 1px בצבע ניטרלי, תגים קטנים וסימן ריבועי קטן על כל רכיב, בהיר או כהה לפי `watchGitHubColorMode` דרך `data-mode`; בלי גופן משלו (הגופן של GitHub עובר בירושה) ובלי `web_accessible_resources`; `lang` ו-`dir` לפי שפת התוסף על המעטפת שבתוך ה-Shadow root, והדף של GitHub לא משתנה; ה-workflow של DOM drift בודק את ה-attributes. ההדגשה (D50) צובעת שם מצב אחד, due today, דרך אותו selector של מצב כמו ב-`states.css`, ו-`highlight-scope.test.ts` בודק את זה. ה-fixtures של `<html>` עדיין מהלכידה האנונימית, עד T7.02.) (סטייה, 2026-11-08, סקירת האבטחה LOW-1: ה-frame מגדיר `font-family: system-ui, sans-serif` במקום לרשת את הגופן של GitHub, כי `@font-face` של הדף יכול להגדיר מחדש שם גופן שעובר בירושה ולצייר תוויות אחרות על הכפתורים, ומשפחה גנרית לא. ב-Windows וב-macOS זה אותו גופן ש-GitHub משתמש בו; בלינוקס הוא עשוי להיות אחר. לא נטען שום גופן, ועדיין אין `web_accessible_resources`.)
- [x] **T7.28** E2E: `tests/e2e/ltr-rtl.spec.ts`: בכל משטח – הלוח (כרטיסים ורשימה צפופה), onboarding, תור הטריאז', popup, badges ופאנל דף הריפו, וה-picker של דף בעלים – באנגלית ובעברית. קבלה: עובר ב-Chromium; `lang` ו-`dir` נכונים בכל משטח; בממשק באנגלית אין אותיות עבריות מחוץ לנתוני משתמש; אין גלילה אופקית, ואייקונים כיווניים מתהפכים לפי הכיוון. כותרת תפריט ההקשר נבדקת ב-T7.18. (בוצע 2026-11-04. שתי בדיקות, הפעלה אחת של התוסף לכל שפה: פרופיל חדש נפתח בעברית, וריצת האנגלית מחליפה שפה פעם אחת ב-onboarding, וההגדרה עוברת ל-popup ול-UI המוזרק. בכל דף של התוסף – ה-onboarding (הפתיחה ושלב הטוקן), הספרייה בכרטיסים וברשימה הצפופה, תור הטריאז', ההגדרות, נתיב הייבוא מדף בעלים וה-popup (לפני השמירה ואחריה, ברוחב 400) – `lang` ו-`dir` על המסמך, באנגלית אין אות עברית בטקסט, בכותרת ובתוויות (`aria-label`, `title`, `placeholder`, `alt`), ואין גלילה אופקית. החצים הכיווניים נבדקים לפי ה-CSS המחושב (`transform`, `scale`, `rotate`): "המשך" ב-onboarding, הקישור לספרייה בכותרת ההגדרות ו"פתיחה בלוח" ב-popup מצביעים לסוף כיוון הקריאה, ו"חזרה לספרייה" בטריאז' לתחילתו. ב-badges, בסרגל ובפאנל המוזרקים: `lang` ו-`dir` על ה-frame שב-Shadow root, ה-`<html>` של GitHub נשאר כמו שהוא, ואין גלילה אופקית.) (סטייה: לפי שינוי ההיקף של המתאם מ-2026-11-04, ה-UI המוזרק נבדק רק ל-`lang`, ל-`dir` ולגלילה האופקית, בלי פתיחת הפאנל, בלי בדיקת האותיות ובלי החץ `ro-forward`, כי תיקון של ה-UI המוזרק רץ אחרי המשימה הזו. בדיקת האותיות מדלגת על אלמנט שמסומן `lang="he"`, כי מתג השפה מציג "עב" גם בממשק באנגלית. נוסף דף ההגדרות, בשביל החץ שבכותרת; החץ הזה מצביע לסוף כיוון הקריאה כמו "המשך", אף שהקישור שלו נקרא "חזרה לספרייה", וה-E2E מתעד את המצב הקיים.) (2026-11-04, אחרי תיקוני הסקירה: החץ של "חזרה לספרייה" בכותרת ההגדרות מצביע עכשיו לתחילת כיוון הקריאה, כמו בטריאז', וה-E2E בודק זאת; ב-UI המוזרק נבדקים גם החצים של "פתיחת הלוח" בסרגל ו"עריכה בלוח" בפאנל הפתוח (לסוף כיוון הקריאה, דרך CDP), ושאין אות עברית ב-UI המוזרק באנגלית.)
- [ ] **T7.13** [ידני] smoke ב-github.com האמיתי. קבלה: badges, עריכה והסתרה עובדים. (ממתין למשתמש: smoke ב-github.com האמיתי אחרי חצי ה-UI.) (2026-11-04, סקירת הקוד H2: לאמת באתר האמיתי שקיצורי המקלדת של GitHub (`s`, `t`, `.`, `y`) לא מגיבים להקלדה בשדות של הפאנל, גם listeners בשלב ה-capture על `document` או `window`, שרואים את האירוע לפני שהוא נעצר ב-Shadow root.) (2026-11-08, ניסיון ראשון חלקי של המשתמש ב-Chrome, עם טוקן fine-grained אמיתי לקריאה בלבד. עבדו: בדיקת הטוקן, הסנכרון הראשון (7 כוכבים ו-72 ריפוזיטוריז משלו, 73 בסך הכול, כמו ב-GitHub), שמירת ריפו בלי כוכב עם תג, והפס המוזרק ב-github.com/proveskit (מחובר, ערכה כהה) עם ייבוא הבעלים. נמצאו: הודעה אדומה בחלון הקופץ בדף chrome://, הוראות טוקן שלא תאמו את הטופס של GitHub (שתי לשוניות, Read-only), שום ספירה אחרי הסנכרון הראשון, "(2)" בתאריכים יחסיים בעברית, שורות קישורים לא קריאות בפרטים, אין סינון לפי תג, אין אישור לשמירת הערה, אין "בחירת כל המוצגים" בייבוא בעלים, ואין אייקון. תוקן בענף `fix/tryout-findings`: כל אלה, כולל סעיף "תגים" בסרגל הצד וכותרת לתג (סטייה: שורות כמו הבעלים ולא מדבקות עם טבעת כמו ב-Main.dc.html, כדי לשמור על מצב הפעיל של D50), הסרה של "(1)" ו-"(2)" (ICU מוסיף גם "(1)" לצורת היחיד), ואייקונים 16/32/48/128 מסימן המותג, שהוקדמו מ-T10.05. נשאר לבדוק באתר האמיתי: badges, עריכה והסתרה, וקיצורי המקלדת של H2.) (2026-11-08, לבדוק באתר האמיתי אחרי תיקוני השער: ש"הצגת הפרטים" ו"שמירה בתוסף" בדף ריפו ו"הוספה מ-<login>" בדף בעלים עדיין פועלים – השער דוחה עכשיו כל אב עם `transform`, `filter`, `zoom` או `mix-blend-mode`, וה-fixtures, שאין בהם ה-CSS של GitHub, לא יראו אם יש כזה; שהגופן של ה-UI המוזרק נראה כמו של GitHub; ושהערה בעברית שמתחילה במילה לועזית נפרשת מימין לשמאל.) (2026-11-08, סבב 3 של הניסיון, בענף `feat/p7-round3`. #16: המשתמש דחה את הסרגל הניטרלי ("זה מבלבל, אני רוצה לדעת שהריפו הזה כבר אצלי") ובחר בנראות על פני L-3 (D56): בדף ריפו הפאנל הסגור אומר מיד "בספרייה" או "לא בספרייה", ובדף של משתמש או ארגון אחר הסרגל אומר "בספרייה: N מתוך M" (M מ-`GET /users/{login}`, שעה בזיכרון) עם "הוספת החסרים מ-<login>", שפותח את ה-picker. #17: מצב ה-forks של המשתמש (D57, T11.06 הוקדם): "מעודכן", "מאחור ב-N", "לפני ב-N" או "התפצל: N לפני, M מאחור", בעברית ובאנגלית עם צורות רבים, בכרטיסים, בשורות ובפרטים של הלוח, בדף ה-fork ב-github.com, ו"יש לכם fork: ..." בדף ה-upstream; פילטר "forks שמאחור ב-upstream" ו"בדיקה עכשיו"; Dexie v7 עם `forkStatus`, ובדיקת מיגרציה שכל שורה של v6 נשארת. באג של אובדן נתונים שנמצא בניסיון: ביטול הייבוא מ-proveskit מחק את 36 הריפוזיטוריז השמורים ואת התיקייה proveskit יחד עם ההערה שהמשתמש כתב בה, מהכפתור "ביטול הייבוא" בכרטיס של הייבוא הקודם, שנקרא כמו "סגירה". תוקן: ה-undo מוחק תיקייה שהוא יצר רק כשאין בה הערה ולא שונתה אחרי הייבוא (ה-`updatedAt` שלה לא אחרי ה-`createdAt` של ה-batch), ואחרת רק מוציא ממנה את הפריטים של הייבוא; הכפתור "החזרת המצב לפני הייבוא..." פותח אישור שאומר מה יוסר ("יוסרו 36 ריפוזיטוריז ששמרת מ-proveskit", הכוכבים, והתיקייה אם אין בה הערה), עם "להשאיר את הייבוא" שמקבל את הפוקוס ולא עושה כלום; הכרטיס של ייבוא קודם נקרא "הייבוא הקודם מ-<login>" עם הזמן שלו, במסגרת מקווקוות על רקע אחר; ודיאלוג מחיקת התיקייה אומר שגם ההערה נמחקת. נבדק שאין מקום אחר שמחליט שתיקייה "ריקה" בלי ההערה: המחיקה מהלוח מפורשת ועם אישור, פעולות ה-bulk רק מוציאות ריפוזיטוריז מתיקייה, וייבוא ה-Lists לא מוחק תיקיות. ההערה שנמחקה: מחיקה של תיקייה משאירה tombstone עם כל השדות, כולל `description`, כך שהיא כנראה עדיין בטבלה `folders` של IndexedDB עם `deletedAt`; אין עדיין ממשק לשחזר אותה. לבדוק באתר האמיתי: השורה בפאנל ובסרגל ושגודל הקופסה לא משתנה בין מצבים, ה-forks בדף ה-fork ובדף ה-upstream, וה-undo עם תיקייה שיש בה הערה.)
- [ ] **T7.14** שער (כולל security-reviewer) ו-PR. קבלה: ה-PR פתוח – עצירה לסקירה. (2026-11-03: סקירת אבטחה ללוגיקה של שלב 7 בוצעה: 0 קריטי, 0 גבוה, 3 בינוני ו-10 נמוך. תוקנו: M1 (host במקום URL ב-`links/*`, `links/open` מה-background, `annotations/byFullNames` רק מהטאבים של בעל הטוקן, וחוזה ה-UI המוזרק ב-3.10), M2 (`capture.pending` ב-`storage.session`, חסם עליון ל-`expiresAt`, הסרת חלקים דמויי סוד מה-URL), M3 (תקציב לכל לשונית, cache של סוג הבעלים, בלי מחיקה מ-github.com, וגרסה קודמת של הערה ב-IndexedDB ל-14 יום), L1 (`setAccessLevel` ל-`storage.local`), L2 (בדיקת import-closure וסמנים מהקבועים של auth), L3 (`hiddenHere` ו-`pageKey`), L4 (נתיבים קבועים ל-`dashboard/open`), L5, L6, L7 (`exclude_matches` ו-`externally_connectable` נעול כחסר), L9 (רשימת הודעות ה-content script נעולה, והחלקים של הפרוטוקול נפרדים) ו-L10. L8 – חלק מהחוזה של חצי ה-UI (3.10).) (2026-11-04: סקירת קוד וסקירת אבטחה לממשק של שלב 7 בוצעו. קוד: 0 קריטי, 2 גבוה, 7 בינוני ו-14 נמוך; אבטחה: 0 קריטי, 0 גבוה, 2 בינוני ו-6 נמוך. תוקנו: אבטחה M-1 (ההערה בפאנל נשמרת רק בלחיצה האמינה על "שמירה", בלי שמירה ב-blur, עם טיוטה בזיכרון לכל ריפו, ו-frame עם `contenteditable="false"`), M-2 (`addTagId` במקום קבוצת התגים, הוספה בטרנזקציה של ה-store, ובדיקה של שני כותבים), L-1 (`noScriptStartedPostMessage`), L-4 חלקית (`dashboard/open` של `#/owner-import/` מ-github.com עולה גם בקשת טוקן), L-5 (`owner/listRepos` רק מדפי התוסף, `folders/list` הוסרה, וה-content script שולח רק סוגים שה-`senders` שלהם כוללים אותו), L-6 (`pausedUntil` עד שעה וזמני כתיבה עד עכשיו, ונשמרים כך תחת הנעילה) ו-L-3 חלקית (הטקסט "לעולם לא מבקש את הטוקן" והמשפט ב-3.10); קוד H1 (render מחדש לתוכן חדש באותו URL ולרכיב או עוגן שיצאו מהדף, ודיווח על עוגן חסר רק בבדיקה החוזרת; render כזה שמקדים את ההקשר של דף חדש מחכה לו; בדיקות דרך `startInjection`), H2 (עצירת אירועי מקלדת ב-Shadow root של כל רכיב), M1 (callbacks של הפאנל, ההסתרה וההצגה פועלים רק כשהדף שלהם עדיין מוצג), M2 (ה-cache של הסיכומים מתאפס בכל ניווט), M3 (הפאנל לפני ה-`react-app` או ה-turbo-frame), M7 חלקית (בדיקות ל-H1, H2, M1 ו-M2), L1 חלקית ("נשמר" נעלם בהקלדה, והטיוטה נשמרת), והחץ "חזרה לספרייה" בכותרת ההגדרות, עם בדיקות ה-E2E של החצים והאותיות ב-UI המוזרק. לא תוקנו, בגלל מגבלת הזמן של התיקון (מתועדים לשלב הבא): אבטחה L-2 (בדיקת נראות לפני "הצגת הפרטים", "שמירה בתוסף" וייבוא), L-3 (מצב סגור זהה ושליפת הסיכום רק בלחיצה), החלק השני של L-4 (טעינת עמוד 1 בלבד בפתיחה); קוד M4 (ניהול פוקוס בטפסים ובסרגל), M5 (nonce ל-`#/capture` ול-`#/repo/...`), M6 (הודעת "ממתינים לתקציב הכתיבה" ב-bulk), שאר M7 (בדיקות M5, M6 ו-`OwnerImportRoute`) ו-L2–L14.) (2026-11-08: תיקוני ההמשך של שתי הסקירות, בענף `fix/p7-review-followups`. תוקנו: קוד M5 (סימן ביקור `?at=<now>`: תפריט ההקשר פותח את `#/capture` איתו, ו-`dashboard/open` מוסיף אותו ל-`#/repo/...` אחרי הבדיקות, כך שלשונית לוח שכבר מציגה את הנתיב קוראת שוב את הלכידה החדשה או פותחת שוב את הפרטים שנסגרו; פילטר שמוקלד בנתיב לא פותח אותם. לא נבדק ב-Chrome אמיתי, אבל עם הסימן כל פתיחה היא hash חדש), M4 (השדה הראשון של "+ תג", "+ קישור" ושינוי כותרת של קישור מקבל פוקוס, Escape ו"ביטול" סוגרים, והפוקוס חוזר לכפתור; אחרי "הסתר" הפוקוס עובר ל"הצגה" ואחרי "הצגה" ל"הסתר", אחרי "שמירה בתוסף" לכפתור של הפאנל, ואחרי "ניקוי" באבחון להודעה שבמקום הרשימה; הפוקוס זז רק בהמשך ללחיצה של המשתמש ורק כשהוא אבוד, ולעולם לא ב-render של ניווט), M6 (`take()` מודיע על כל המתנה, וה-unstar וה-undo שלו מציגים "ממתינים לתקציב הכתיבה עד <שעה>" כשהמשבצת הבאה רחוקה יותר מ-10 שניות; "ביטול" עובד גם בהמתנה), שאר M7 (בדיקות ל-M5, ל-M6 עם bucket מושהה, ל-poll של ייבוא רץ עד "הסתיים", ולטעינה לפי עמוד עם התקרה של 500), אבטחה L-3 (הפאנל הסגור זהה לכל ריפו – הסמל, "הצגת הפרטים" ו"הסתר" – והדף לא מבקש עליו סיכום; "הצגת הפרטים" מביאה את הפרטים, וריפו שלא בספרייה מקבל שם "שמירה בתוסף", ואחרי השמירה את הפרטים), L-2 (ל"הצגת הפרטים", "שמירה בתוסף" ו"ייבוא מ-<login>" נדרשת לחיצה אמינה על host גלוי: מחובר לדף, `checkVisibility` כשהדפדפן תומך, ואטימות של 90% לפחות עד השורש; כללי `:host` עם `!important` נועלים את ה-opacity, ה-visibility, ה-filter, ה-transform, ה-position, ה-clip-path וה-mask של ה-host), החלק השני של L-4 (עמוד 1 בלבד בפתיחת `#/owner-import/<login>`, וכל עמוד נוסף בלחיצה), וקוד L5 (`hasNext` נשמר, ואחרי חמישה עמודים "הרשימה נעצרת ב-500"), L8 (סגירה בזמן טעינה נשארת סגורה), L14 (`maxWaitMs` חוסם את ההמתנה כולה, לא כל המתנה לבד) ו-L7 חלקית (בדף ריפו כבר אין קריאת סיכום, ולכן כשל לא נראה שם כמו "לא בספרייה"). לא תוקנו, בגלל מגבלת הזמן: קוד L2, L3, L4, L6, L7 בסרגל של טאבי הרשימה, L9, L10, L11, L12 ו-L13; וב-L-2 לא נבדקים כיסוי בידי אלמנט אחר של הדף (IntersectionObserver v2) ותזוזה של ה-host לפני הלחיצה – סיכון מקובל, ב-3.10.) (2026-11-08, סבב תיקוני השער, בענף `fix/p7-gate-review`, אחרי סקירת הקוד (0 קריטי, 0 גבוה, 2 בינוני, 6 נמוך) וסקירת האבטחה (0 קריטי, 0 גבוה, 0 בינוני, 3 נמוך) של `fix/p7-review-followups`. תוקנו: קוד M-A (פרטים שנסגרו לא נפתחים שוב ב-Back וב-Forward בין שני סימני ביקור: רק סימן מאוחר מכל סימן שנראה בנתיב פותח, בהשוואה כמספר שלם); M-B (הלשונית זוכרת ב-`sessionStorage` את סימן הלכידה הגדול ביותר שקראה, ונתיב לכידה עם סימן שלא גדול ממנו לא קורא שוב ועובר לספרייה ב-`replace`; הבדיקה עוברת דרך at=1, at=2 ו-Back, בלי שמירה אמיתית באמצע, כי השמירה רק מפעילה את אותו Back); PRD.md:617 (3.10 אומר עכשיו מה נבדק בזמן הלחיצה, מה בזמן ה-render ומה לא נבדק); אבטחה LOW-1 וקוד L-A, ההקשחה הזולה ((a) ו-(c)): כללי `:host` ל-mix-blend-mode, translate, scale, rotate, zoom ו-offset-path, ו-mask בבדיקת ה-CSS; האב נבדק ל-filter, ל-mask-image, ל-mix-blend-mode, ל-transform ולחלקיו ול-zoom; host גדול מהחלון נדחה; host שלא צמוד לעוגן נחשב מיושן ומוחלף; `checkOpacity` ו-`checkVisibilityCSS`; ובטקסט `system-ui` (סטייה קטנה מ-D53, ב-T7.27), `-webkit-text-fill-color`, `-webkit-text-security`, `text-shadow`, `text-indent` ו-`writing-mode`; בדיקות Playwright ב-`injections.spec.ts`: כלל `!important` של הדף ו-style inline עם `!important` לא משנים את ה-opacity, ה-filter, ה-blend וה-zoom המחושבים של ה-host (נכשלה על ה-build הקודם ב-blend וב-zoom), ולחיצה אמיתית על "הצגת הפרטים" מתחת לאב עם `filter: opacity(0)` לא שולחת `annotations/get`, ובלי ה-filter אותה לחיצה פותחת; ובדיקת unit עם `checkVisibility` מדומה (L-F); אבטחה LOW-2 חלקית ("+ תג", "+ קישור" ועריכת כותרת נפתחים רק מלחיצה אמינה; שרשרת ההקשות נוספה לסיכון של M-1 ב-3.10); LOW-3 (`mayReadSummaries` רק לטאבים של בעל הטוקן; 3.2 ו-T7.06); קוד L-B (בדיקת הפוקוס מתחילה מפוקוס אבוד, ונכשלת כש-render של ניווט לוקח אותו), L-C (סימן הביקור נוסף רק ב-`openDashboard()`, ל-`#/repo/...` ול-`#/capture`, כך שגם "פתיחה בלוח" של ה-popup אחרי שמירה מסומן), L-D (אחרי "טעינת עוד" שמביאה את העמוד האחרון הפוקוס עובר לשורה החדשה הראשונה שאפשר לבחור, ובתקרה להודעה), L-E (המילים המדויקות עם השעה, ושום הודעה בהמתנה של 10 שניות או פחות), וה-nits (`RepoPagePanel.test.tsx` מתחת ל-400 שורות, `panel-forms.ts` משותף ל-Escape ול-submit, ושני `const` ב-`InjectToolbar`); מדוח הניסיון הראשון: לתג שכבר לא קיים כותרת משלו ("התג הזה כבר לא קיים") ושורה שמסבירה, וב-popup במצב noTab נשאר "פתיחת הלוח" אחד, זה שבראש; מסבב 2 של הניסיון: הערה לתיקייה (#13) – תיבת "הערה" בדף התיקייה מתחת לשם ולפעולות, אותו שדה של הערת הריפו (שמירה אחרי הפסקה בהקלדה ובעזיבת השדה, רמז, "שומר…" ו"נשמר ב-HH:MM"), שנשמרת ב-`Folder.description` עם תקרה של 20,000 תווים כמו הערה (הייתה 500; הסכמה רק התרחבה, כך שקבצי ייצוא ישנים עדיין נכנסים; ה-payload של Gist ב-P8 יישא אותה כשדה של התיקייה), והתיאור כבר לא מוצג פעמיים; כיוון ההערה (#14) – לפי האותיות של הטקסט ולא לפי הראשונה (`shared/text/text-direction.ts`: מימין לשמאל כשיש לפחות אותן אותיות עבריות וערביות כמו לטיניות, כתובות לא נספרות, ובלי אותיות – כיוון הממשק), בשדה של הערת הריפו ושל התיקייה בזמן ההקלדה, בתצוגה המקדימה בכרטיס, בגרסה הקודמת של ההערה, בהערה של הפאנל המוזרק וב-badge (סטייה מ-`dir="auto"` של T3.09; ברשימה הצפופה אין הערה, ותיאור התיקייה מוצג רק בתיבה); והסרגל של דף בעלים (#15) – "הוספה מ-<login>" במקום "ייבוא מ-<login>", אותו טקסט בכל מצב של הספרייה, וב-picker "כבר בספרייה: N מתוך M" (השורות האלה כבר היו מסומנות ולא ניתנות לבחירה); ומהנמוכים הישנים של סקירת ה-UI (אופציונלי): L2 (שחזור אחד גם בלחיצה כפולה, וכותרת "לפני השחזור" אחריו), L3 (בלי כפתור "ייבוא נוסף" מת בכרטיס של ייבוא קודם, Undo נשלח פעם אחת, וקריאת סטטוס שעוד לא חזרה מדלגת על הסבב הבא), L4 (שם הכפתור של שורה בבעלים כולל את מה שמוצג ואת הריפו), L6 ("חוזרים ללוח" כשהלשונית חוזרת אחורה, במקום "הטאב נסגר"), L11 (הספרייה בלכידה מדורגת פעם אחת, והקלדה רק מסננת) ו-L13 (מצב הצבע לפי שם הערכה הפעילה של GitHub, כי ערכת היום יכולה להיות כהה). לא תוקנו: IntersectionObserver v2 (LOW-1 (b)) ובדיקת ה-Playwright של listener שמציג את ה-host רק בזמן הלחיצה, שתלויה בו – לא נכנסו בזמן, וב-fixtures אי אפשר לראות אם אלמנט של GitHub מכסה חלק מה-host ומבטל בשקט את הכפתורים; הסיכון ב-3.10, וב-Firefox הוא נשאר גם עם v2; `seen` לכתיבות שבתוך הפאנל (LOW-2), כי בלי v2 הוא לא עוצר את העקיפה, ובדיקת הגודל הייתה דוחה כתיבה בפאנל גבוה מהחלון; והנמוכים הישנים L7 בסרגל של טאבי הרשימה (קריאה שנכשלה נראית כמו "אין כאן ריפו בספרייה"), L9, L10 ו-L12. לבדוק באתר האמיתי: ב-T7.13.) (2026-11-08, סבב 3, בענף `feat/p7-round3`: תיקוני סקירת הקוד הסופית (0 קריטי, 0 גבוה, 1 בינוני, 8 נמוך) וסקירת האבטחה הסופית (0 קריטי, 0 גבוה, 0 בינוני, 4 נמוך) של `d5f24d8..188755a`. תוקנו: קוד M1 – השער לא דוחה משתמשים אמיתיים בשקט: html ו-body פטורים מבדיקת ה-filter, ה-mask, ה-blend וה-zoom (ה-opacity שלהם עדיין נכפל), transform נמדד לפי הגודל שבו ה-host מצויר, zoom כמכפלה, ורוחב בפיקסלים שלמים; לחיצה אמינה שנדחתה מציגה `errors.inject.hiddenHost` ונרשמת באבחון עם שם הבדיקה בלבד; בדיקות E2E לאב עם `will-change`, `contain`, `position: sticky`, `opacity: .95` ו-`translateZ(0)` ול-`html { filter: invert(1) hue-rotate(180deg); zoom: .9 }`. אבטחה: LOW-4 (סיומת אקראית לכל טעינה לשמות המשתנים `--ro-*`, ובדיקת E2E עם כללי `@property` של הדף), LOW-6 (`all: initial` ב-`:host` לפני הנעילות, וגם outline, `-webkit-mask-box-image` ו-`backface-visibility`; `::before` ו-`::after` בלי תוכן; נעילות הטקסט של ה-frame; ובבדיקת האב גם `-webkit-mask-box-image-source`), שלושת המשפטים של 3.10, ו-LOW-7 (הערה ב-3.8; `githubList.description` לא נוסף, כי P9 לא נבנה). קוד: L1 (כיוון ההערה – כל כתב אחר משמאל לימין, ואסימוני קוד לא נספרים), L2 (host לפני או אחרי העוגן נשאר כל עוד יש לו אותו הורה, כך שאלמנט ש-GitHub מכניס ביניהם לא סוגר פאנל פתוח), L3 (הערת התיקייה נשמרת כפי שהוקלדה), L4 (`<bdi>` לתווית ההערה בכרטיס), L5 (סימני ביקור לפי מה שהלשונית ראתה ולא לפי סדר השעון; הסימן היחיד ש-build קודם שמר עדיין נקרא), L6 (הפוקוס עובר לרשימה כשאין שורה חדשה לבחירה), L7 (הכותרת של השחזור מתחילה מחדש כשמגיעה גרסה חדשה), L8 (צורה אחת לסימן ולאייקונים), ושני פערי הבדיקה (הזמן של השמירה השנייה, ושמירה שנכשלה של הערת התיקייה). לא תוקן: אבטחה LOW-5 – נרשם כסיכון שנשאר ב-3.10, כי ה-fixtures לא יכולים להראות Shadow roots ש-GitHub מצמיד בקוד ו-`assignedSlot` מחזיר null ב-root סגור, ודחייה של כל אב שהוא shadow host עלולה לפגוע במשתמש אמיתי. לבדוק באתר האמיתי לפני ה-merge, לפי סקירת הקוד: "הצגת הפרטים", "שמירה בתוסף" ו"הוספת החסרים מ-<login>" ב-100% וב-90% זום, ופעם עם Dark Reader במצב filter.) (2026-11-08, סבב 4, בענף `fix/p7-round4` מ-c835dcb: תיקוני סקירת הקוד (0 קריטי, 0 גבוה, 2 בינוני, 13 נמוך) וסקירת האבטחה (0 קריטי, 0 גבוה, 0 בינוני, 4 נמוך) של סבב 3. תוקנו: קוד M1 (כיוון ההערה בודק כל מילה לבד, בזמן לינארי: 20,000 תווים בפחות מ-50ms), M2 (טבעת הפוקוס בתוך הכפתור; ברוחב רכיב מתחת ל-640px שתי שורות בגובה קבוע של 76px; בדיקת E2E ב-400px), L2 (שורת המונה מתחילה ריקה אצל כל בעלים), L3 (N לבד כש-N גדול מ-M), L4 ("בדיקה עכשיו" אומרת, בעברית ובאנגלית, כמה forks לא נבדקו או שהבדיקה נעצרה מוקדם; והסף נקרא גם מ-404 ו-422), L5 (מצב ה-forks ב-liveQuery משלו, לכל היותר פעם בשנייה), L6 (מצב fork רק ל-fork פעיל בבעלות, ושורות אחרות נמחקות), L7 (ריצה אחת משותפת לסנכרון ול"בדיקה עכשיו"), L8 (הסיבה של לחיצה שנדחתה נמחקת בלחיצה שעובדת), L9 (אחרי ביטול שאושר הפוקוס עובר לשורת המצב; בדיקות לפוקוס ההתחלתי על "השארת הייבוא" ול-Escape), L10 (טבעת גלויה לרשימה ולהודעת התקרה כשהן מקבלות את הפוקוס ב-picker), L11 (בדיקות הפוקוס מחכות ב-waitFor, ו-asyncUtilTimeout של 3 שניות), L12 (בדיקת E2E של גודל ה-host בכל המצבים), L13 (ה-chip של ה-fork נחתך עם שלוש נקודות, `RestoreResult` במקום `Result`, וההערות הישנות של L-3) ו-L1 חלקית (מסנן שמעלים את הדף על html או body נדחה); אבטחה LOW-1 (דלי משלה ל-`owner/libraryCount`, ו-404 וכשל ולידציה נשמרים שעה), LOW-2 (תקרה של 20 ריפוזיטוריז שונים בדקה ל-`annotations/state`, ובדיקת ה-E2E של L12), LOW-3 (כל גוף נקרא כ-stream עם תקרה של 5MB; כשל של fork אחד לא עוצר את הריצה, ו-`attemptedAt` שולח אותו לסוף התור; הסף של 500 נבדק גם אחרי 404 וכשל) ו-LOW-4 (`scale` ו-`translate` בתלת-ממד בבדיקת הגב, ו-opacity, brightness, contrast ו-blur על html ו-body), והניסוחים ב-3.2, 3.10 וב-D57. לא נעשה: הטקסט כתוכן שנוצר ב-CSS (LOW-2, אופציונלי) – לא הוכח ש-`window.find` מדלג עליו ושקוראי מסך מקבלים אותו; `page=2` ב-compare (LOW-3) – לא אומת מול התיעוד בלי רשת, ולכן נשארה התקרה של 5MB, ו-fork שה-compare שלו גדול ממנה לא יקבל מצב; mask ו-blend על html ו-body (LOW-4, אופציונלי) נשארים פטורים; ו-host שנעלם עדיין מדווח כ-`visibility` (L1). fork שעוד לא נבדק אף פעם ונכשל לא מקבל `attemptedAt` (אין לו שורה) ונשאר בראש התור, אבל כבר לא חוסם את האחרים. אין שינוי סכמה: `attemptedAt` הוא שדה בלי אינדקס, והגרסה נשארת 7. (סטייה: מתחת ל-480px שם המותג בראש ובסרגל מוסתר, כדי שהמצב לא ייחתך; ריצה של "בדיקה עכשיו" שמגיעה בזמן ריצה אחרת מצטרפת אליה גם כשביקשה דבר אחר; והתקרה של 5MB נספרת עכשיו בבתים גם ב-GraphQL, שבה נספרה בתווים.) לבדוק באתר האמיתי: הראש והסרגל בטלפון ובזום של 200%, ו"בדיקה עכשיו" על כל ה-forks.)

### Phase 8 — Gist sync
- [ ] **T8.01** ענף `feat/p8-gist-sync`; לבדוק ש-G7 מוכרע. קבלה: אסטרטגיית הגודל וההרשאה מתועדות.
- [ ] **T8.02** RED→GREEN: `github-api/gist-api.ts`. קבלה: msw ל-201, 200, 404, 401 ו-`truncated`.
- [ ] **T8.03** RED→GREEN: `gist-sync/gist-payload.ts`. קבלה: בדיקת ה-schema מראה שאין טוקן, הגדרות, metadata, או `fullName` של ריפוזיטוריז פרטיים.
- [ ] **T8.04** RED→GREEN: `gist-sync/merge.ts`. קבלה: property tests של קומוטטיביות ואידמפוטנטיות; tombstone מול עדכון; תגים כפולים.
- [ ] **T8.05** RED→GREEN: Dexie v6 ו-`gist-sync/note-conflicts-store.ts`. קבלה: עריכה מקבילה יוצרת עותק קונפליקט.
- [ ] **T8.06** RED→GREEN: `gist-sync/gist-sync.ts`. קבלה: מרוץ מדומה מתכנס, יש גיבוי לפני מיזוג, ו-Gist שנמחק גורם להשבתה מסודרת.
- [ ] **T8.07** RED→GREEN: `gist-sync/gist-scheduler.ts`. קבלה: debounce של 30 שניות, alarm שעתי והרצה בהפעלה.
- [ ] **T8.08** RED→GREEN: `gist-sync/tombstone-gc.ts`. קבלה: לא מוחק לפני שכל המכשירים סונכרנו.
- [ ] **T8.09** RED→GREEN: `GistSyncSettings.tsx` ו-`NoteConflicts.tsx`. קבלה: אזהרת "סודי אינו פרטי" מוצגת לפני ההפעלה.
- [ ] **T8.10** אינטגרציה: שני DB-ים מול שרת Gist מדומה. קבלה: התכנסות אחרי עריכות בשני הצדדים.
- [ ] **T8.13** RED→GREEN: קישורים (FR-17) ב-`gist-sync/gist-payload.ts` וב-`gist-sync/merge.ts`, כרשומות נפרדות עם tombstones. קבלה: ב-property tests ובאינטגרציה של T8.10, הוספות מקבילות של קישורים שונים לאותו ריפו בשני מכשירים נשמרות שתיהן; עריכת כותרת מול הסרה מוכרעת ב-LWW; אותו URL אצל אותו בעלים מוכרע לפי ה-`id` הקטן; הסדר זהה בשני המכשירים; רשומת קישור לא תקינה ב-Gist מדולגת ונרשמת באבחון; מיזוג שחוצה את תקרת ה-50 לא מוחק קישורים.
- [ ] **T8.14** RED→GREEN: `repairTree` (FR-18) אחרי כל מיזוג ב-`gist-sync/merge.ts`, עם הודעה חד-פעמית ורשומת אבחון. קבלה: באינטגרציה של T8.10, העברה של X תחת Y במכשיר אחד ושל Y תחת X במכשיר השני מתכנסת לעץ בלי מעגל, והתיקייה שעודכנה אחרונה עוברת לרמה העליונה; תיקייה שתיקיית האב שלה נמחקה במכשיר אחר עוברת לרמה העליונה; העברות מקבילות שיוצרות רמה 5 מתוקנות; שני המכשירים מגיעים לאותו עץ; `repairTree` אידמפוטנטי.
- [ ] **T8.15** RED→GREEN: `SavedRepo` ו-`ImportBatch` (FR-19) ב-`gist-sync/gist-payload.ts` וב-`gist-sync/merge.ts`. קבלה: ריפו שנשמר במכשיר אחד מופיע כשמור במכשיר השני, והרענון שם מביא את ה-metadata; `fullName` של ריפו שמור פרטי לא נכנס ל-payload; כתיבות כוכב ממתינות רצות רק במכשיר המקור; undo של batch חסום בכל מכשיר כל עוד יש פריטים ממתינים.
- [x] **T8.16** RED→GREEN: תוקף הטוקן (D62) מהכותרת `github-authentication-token-expiration` של `GET /user` ב-`http-client` וב-`verifyToken`, ו-`expiresAt` בפרופיל (null לטוקן בלי תוקף); פרופיל ישן בלי התאריך שואל פעם אחת מהספרייה (`auth/expiry-backfill.ts`). (בוצע 2026-12-24.)
- [x] **T8.17** RED→GREEN: טוקן שמור שאי אפשר לקרוא (D62): `readToken` מחזיר `unreadable`, ו-`useAuthStatus` מחזיר `lost`. (בוצע 2026-12-24.)
- [x] **T8.18** RED→GREEN: 401 בסנכרון ה-Gist לא מכבה אותו (D62, `errors.gist.tokenRefused`); 403 ו-404 כמו קודם. (בוצע 2026-12-24.)
- [x] **T8.19** RED→GREEN: `gist/findBackup` מוצא את הגיבוי בלי לשנות כלום, עם המונים ומספר הגרסאות; בלי גיבוי קבוע ריק במכשיר בלי מידע משתמש; הסימון `gist.syncedOnce` (D62). (בוצע 2026-12-24.)
- [x] **T8.20** RED→GREEN: אשף השחזור ב-`src/features/restore/` (D62): הטוקן, הגיבוי שנמצא ו"שחזור הכל", מה חזר; וההצעה לשחזר בחיבור במכשיר חדש. (בוצע 2026-12-24.)
- [x] **T8.21** RED→GREEN: "חידוש הטוקן" ב-`#/onboarding/renew` וההתראות מעל הספרייה (D62). (בוצע 2026-12-24.)
- [x] **T8.22** E2E: שחזור אחרי מחיקת המידע המקומי, בעברית ובאנגלית, מול נקודות הקצה של Gist בשרת המדומה (`tests/e2e/restore.spec.ts`). (בוצע 2026-12-24.)
- [ ] **T8.11** [ידני] בדיקה על שני פרופילי דפדפן. קבלה: תג והערה עוברים בין הפרופילים.
- [ ] **T8.12** שער (security-reviewer) ו-PR. קבלה: ה-PR פתוח – עצירה לסקירה.

### Phase 9 — Lists write-back
- [ ] **T9.01** ענף `feat/p9-lists-writeback`; לבדוק ש-G1, G2, G3 ו-G6 מוכרעים. קבלה: ערכי ה-throttle וההרשאה מתועדים.
- [ ] **T9.02** [תלוי G1 = classic] RED→GREEN: `github-lists/lists-token.ts` והסבר ב-onboarding. קבלה: הטוקן השני משמש רק למוטציות של Lists.
- [ ] **T9.03** RED→GREEN: Dexie v7 (`listsOutbox`, `listsRuns`). קבלה: בדיקת המיגרציה עוברת.
- [ ] **T9.04** RED→GREEN: מוטציות ב-`github-lists/lists-graphql.ts`, וטיפול ב-`errors`. קבלה: HTTP 200 עם `errors` הופך לשגיאה עם סוג מוגדר.
- [ ] **T9.05** RED→GREEN: `github-lists/budget.ts`. קבלה: 32 רשימות, שם של עד 32 תווים, תיאור של עד 160 תווים, וייחודיות.
- [ ] **T9.06** RED→GREEN: `github-lists/plan-writeback.ts`. קבלה: החברות ברשימות לא מנוהלות נשמרת תמיד; no-op; ריפוזיטוריז שלא בכוכב מוחרגים לפי G2; ריפו פרטי לא נכתב לרשימה ציבורית; drift מזוהה.
- [ ] **T9.07** RED→GREEN: `github-lists/throttle.ts`, מעל ה-bucket המשותף `github-api/write-throttle.ts` (T7.23). קבלה: לא חורג מ-60 לדקה ו-450 לשעה (או מערכי G3), גם אחרי הפעלה מחדש מדומה.
- [ ] **T9.08** RED→GREEN: `github-lists/{outbox-store,outbox-runner}.ts`. קבלה: ממשיך אחרי הריגה, ו-403 משני גורם להמתנה.
- [ ] **T9.09** RED→GREEN: `github-lists/verify.ts`, snapshot ושחזור. קבלה: אי-התאמה → עד 2 ניסיונות חוזרים → failed, והשחזור מחזיר את החברות.
- [ ] **T9.10** RED→GREEN: `ListsMappingPanel.tsx` ו-`WritebackPreview.tsx`. קבלה: אין מוטציה בלי אישור, ומונה X/32 מוצג.
- [ ] **T9.11** E2E: `tests/e2e/lists-writeback.spec.ts` מול GraphQL מדומה. קבלה: עובר ב-Chromium.
- [ ] **T9.14** RED→GREEN: שיטוח (FR-18, D44) ב-`github-lists/plan-writeback.ts`, והסבר ב-`ListsMappingPanel.tsx`. קבלה: הסט הרצוי של תיקייה ממופה הוא הריפוזיטוריז הייחודיים בכל תת-העץ; תת-תיקייה ממופה בנפרד רק בבחירה מפורשת, וצורכת רשימה נוספת מתוך 32; ריפו פרטי בתת-תיקייה לא נכתב לרשימה ציבורית; ריפו שהוסר ב-GitHub ונמצא בתת-תיקייה מוצג ב-preview, עם בחירה בין הסרה מתת-העץ לבין החזרה לרשימה; ריפוזיטוריז שלא בכוכב בתת-התיקיות מוחרגים לפי G2.
- [ ] **T9.15** RED→GREEN: ריפוזיטוריז ששמורים בתוסף (FR-19) ב-`plan-writeback.ts` וב-`WritebackPreview.tsx`: דילוג, הערה עם מספרם, והצעה לסמן אותם בכוכב. קבלה: ריפו שמור בתיקייה ממופה, או בתת-תיקייה שלה, לא נשלח לאף מוטציה; ההצעה לסמן בכוכב דורשת אישור ועוברת ב-bucket המשותף.
- [ ] **T9.12** [ידני] ניסוי אמיתי: תיקיית בדיקה אחת עם עד 5 ריפוזיטוריז בכוכב, ברשימה פרטית. קבלה: הקריאה החוזרת תואמת, ורשימות אחרות לא השתנו.
- [ ] **T9.13** שער (security-reviewer) ו-PR. קבלה: ה-PR פתוח – עצירה לסקירה.

### Phase 10 — אריזה וחנויות
(בוטל: המשתמש ביטל את השלב ב-2026-12-24.)
- [ ] **T10.01** ענף `chore/p10-release`. קבלה: הענף קיים.
- [ ] **T10.02** הגדרות Firefox: `browser_specific_settings.gecko` (`id` placeholder, `strict_min_version`) והצהרת איסוף נתונים. קבלה: `web-ext lint` נקי.
- [ ] **T10.03** RED→GREEN: `auth/host-permission-check.ts`. קבלה: ה-onboarding מבקש host permission כשהיא חסרה.
- [ ] **T10.04** RED→GREEN: `follow-ups/notification-capabilities.ts`. קבלה: בלי תמיכה בכפתורים, ההתראה נשלחת בלעדיהם.
- [ ] **T10.05** נכסי חנות ב-`store/`: אייקונים, צילומי מסך ב-en וב-he, טקסטי listing והצדקת הרשאות. קבלה: כל הקבצים קיימים.
- [ ] **T10.06** `README.md` ו-`PRIVACY.md` (ייתכן שה-hook ידרוש אישור). קבלה: מדיניות הפרטיות מתארת "אין שרת, אין analytics" ואת אופן אחסון הטוקן.
- [ ] **T10.07** [ידני — עצירה] סקירת פרטיות: `research_notes/` ו-`reports/` לא במעקב, gitleaks נקי, ואין handle או מספרי חשבון ב-repo. קבלה: המשתמש מאשר.
- [ ] **T10.08** CI: `wxt zip` לשלושת הדפדפנים כ-artifacts. קבלה: שלושה קובצי zip בהרצה.
- [ ] **T10.12** CI: בדיקת שחרור לפונטים (D54) על ה-zip של כל דפדפן, אחרי `wxt zip` (T10.08). קבלה: כל zip כולל את קובצי ה-woff2 ואת שלושת קובצי ה-OFL; אין בו הפניה ל-`fonts.googleapis.com` או ל-`fonts.gstatic.com`; כשל בבדיקה מכשיל את ה-build.
- [ ] **T10.09** [ידני] רשימת ה-smoke מ-Phase 10 ב-Chrome, ב-Edge וב-Firefox. קבלה: כל עשרת הסעיפים עוברים בכל דפדפן.
- [ ] **T10.10** [ידני, אופציונלי] הגשה לחנויות. קבלה: ההגשה נוצרה, או שהמשתמש החליט במפורש לא להגיש.
- [ ] **T10.11** שער ו-PR. קבלה: ה-PR פתוח – עצירה לסקירה.

### Phase 11 — later (אופציונלי)
- [ ] **T11.01** RED→GREEN: `ics-export/ics.ts` (escaping, line folding) וכפתור הורדה. קבלה: הקובץ נפתח ביומן ומכיל את כל הפריטים הפתוחים.
- [ ] **T11.02** RED→GREEN: ייצוא ל-Raindrop דרך optional host permission וטוקן משתמש. קבלה: ההרשאה מתבקשת רק בהפעלה.
- [ ] **T11.03** RED→GREEN: ייצוא ל-Todoist. קבלה: נוצרת משימה עם תאריך יעד לכל פריט שנבחר.
- [ ] **T11.04** OAuth device flow כחלופה ל-PAT. קבלה: התחברות בלי להדביק טוקן.
- [ ] **T11.05** side panel ב-Chromium וב-Firefox. קבלה: הלוח נפתח כפאנל בשני הדפדפנים.
- [x] **T11.06** מידע upstream ל-forks, לפי G6. קבלה: פילטר "forks שנטשו" עובד בלי לחרוג מהתקציב. (בוצע 2026-11-08.) (סטייה: הוקדם ל-P7, סבב 3, לבקשת המשתמש (D57): "כמה מאחור" ולא "האם נטוש" – המצב מול ה-upstream ("מעודכן", "מאחור ב-N", "לפני ב-N", "התפצל") בכרטיסים, בשורות ובפרטים, בדף ה-fork ובדף ה-upstream ב-github.com, פילטר "forks שמאחור ב-upstream" (`behind=1`) במקום "forks שנטשו", ו"בדיקה עכשיו". G6 לא הוכרע (S6 לא הורץ), ולכן לפי הענף השמרני: קריאה של `GET /repos/{fork}` לכל fork, תחת התקציב של D57.)
- [x] **T11.07** התגים של המקור על ה-forks של המשתמש (D63): ההגדרה `forkTags`, `shownTagIds` לחיפוש ולסינון, התגים המקווקווים בכרטיסים, בפרטים וב-github.com, והקישור ל-fork בדף המקור. קבלה: חיפוש וסינון לפי תג של המקור מוצאים גם את ה-fork, וכשההגדרה כבויה לא; E2E ב-`tests/e2e/fork-tags.spec.ts`. (בוצע 2026-12-25.)
- [x] **T11.08** העיצוב החדש בלוח (D64): ההגדרה `look` והמעבר בלחיצה אחת, הטוקנים, הגופנים והגבול של ה-CSS, הכריכות, הספרייה והגיליון, התזכורת של היום והפעולות המהירות. קבלה: פרופיל חדש נפתח בעיצוב החדש, "חזרה לעיצוב המקורי" מחזירה בלחיצה אחת בלי לשנות מידע, וכל יעד הוא לפחות 44 על 44; E2E ב-`tests/e2e/new-look-library.spec.ts` וב-`tests/e2e/new-look-switch.spec.ts`. (בוצע 2026-12-25.)
- [ ] **T11.09** העיצוב החדש בחלון הקופץ וב-github.com (D64), לפי אותה הגדרה. קבלה: "חזרה לעיצוב המקורי" מחזירה גם אותם בלחיצה אחת, והמידע לא משתנה.

---

**WAITING FOR CONFIRMATION**: Proceed with this plan? (yes / no / modify)

