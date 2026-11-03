import type { Messages } from './en';

export const he: Messages = {
  'app.name': 'Repo Organizer for GitHub',
  'app.tagline': 'כוכבים וריפוזיטוריז, במקום אחד',
  'app.version': 'גרסה {version}',
  'app.privacy': 'אין שרת ואין analytics. כל התגים, ההערות והתאריכים נשמרים בדפדפן שלך.',
  'dashboard.placeholder.title': 'הריפוזיטוריז שלך יופיעו כאן',
  'dashboard.placeholder.body': 'חיבור טוקן של GitHub והסנכרון הראשון יגיעו בשלב הבא.',
  'language.toggle.label': 'EN',
  'language.toggle.aria': 'מעבר לאנגלית',
  'repos.count': {
    one: 'ריפו אחד',
    two: 'שני ריפוזיטוריז',
    other: '{count} ריפוזיטוריז',
  },
  // Phase 1, part B: the Catalog theme control and the dashboard demo screen (T1.11, T1.17).
  'app.shortName': 'Repo Organizer',
  'theme.legend': 'ערכת נושא',
  'theme.light': 'בהירה',
  'theme.dark': 'כהה',
  'theme.system': 'מערכת',
  'demo.title': 'כרטיסים לדוגמה',
  'demo.subtitle': 'כך ייראו הריפוזיטוריז שלך אחרי הסנכרון הראשון.',
  'demo.folder.research': 'מחקר',
  'demo.folder.tools': 'כלים',
  'demo.noFolder': 'בלי תיקייה',
  'demo.repo.organizer':
    'תגים, תיקיות, הערות ותאריכי מעקב לריפוזיטוריז שסימנת בכוכב ולריפוזיטוריז שלך.',
  'demo.repo.dotfiles': 'הגדרות של המעטפת, העורך והטרמינל, במקום אחד.',
  'demo.repo.tokens': 'טוקנים של עיצוב וסולמות טיפוגרפיה לסגנון הקטלוג.',
  'demo.tag.extension': 'תוסף-דפדפן',
  'demo.tag.toTry': 'לנסות',
  'demo.tag.selfHosted': 'self-hosted',
  'demo.tag.ui': 'השראה-UI',
  'demo.due.today': 'היום',
  'demo.starred': {
    one: 'סומן לפני יום',
    two: 'סומן לפני יומיים',
    other: 'סומן לפני {count} ימים',
  },
  // Phase 2: errors of the GitHub client, the token and messaging (see en.ts).
  'errors.github.auth':
    'GitHub לא קיבל את הטוקן. ייתכן שהוא שגוי, שפג תוקפו או שבוטל. הנתונים המקומיים שלך בטוחים.',
  'errors.github.rateLimit': 'הגעת למגבלת הבקשות של GitHub. הסנכרון ימשיך אחרי {time}.',
  'errors.github.secondaryRateLimit': 'GitHub ביקש להאט. הסנכרון ינסה שוב בעוד כמה דקות.',
  'errors.github.notModified': 'שום דבר לא השתנה ב-GitHub מאז הבדיקה האחרונה.',
  'errors.github.network': 'אין חיבור ל-GitHub. כדאי לבדוק את החיבור; הסנכרון ינסה שוב אוטומטית.',
  'errors.github.validation': 'GitHub החזיר נתונים בפורמט לא צפוי, והם לא נשמרו.',
  'errors.github.http': 'GitHub החזיר שגיאה (סטטוס {status}).',
  'errors.auth.tokenFormat': 'זה לא נראה כמו טוקן של GitHub. יש להדביק את הטוקן כולו, בלי רווחים.',
  'errors.auth.storage': 'לא הצלחנו לשמור את הטוקן בדפדפן הזה. כדאי לנסות שוב.',
  'errors.messaging.invalid': 'הבקשה לא הובנה.',
  'errors.messaging.forbidden': 'לדף הזה אין הרשאה לשלוח את הבקשה הזו.',
  'errors.messaging.unsupported': 'הפעולה הזו עוד לא זמינה.',
  'errors.messaging.unavailable': 'רכיב הרקע של התוסף לא ענה. כדאי לנסות שוב.',
  'errors.messaging.failed': 'משהו השתבש. כדאי לנסות שוב.',
  // Phase 2, part B: the corpus sync (see en.ts).
  'errors.sync.storage':
    'לא הצלחנו לשמור את הריפוזיטוריז בדפדפן הזה. הסנכרון ינסה שוב מאוחר יותר, ושום דבר לא אבד.',
  'errors.sync.noToken': 'קודם צריך לחבר טוקן של GitHub, ואז לסנכרן.',
  // Phase 2, part C: settings, the dashboard and onboarding (see en.ts).
  'errors.settings.invalid': 'ההגדרה הזו לא זמינה.',
  'errors.settings.storage': 'לא הצלחנו לשמור את ההגדרה בדפדפן הזה. כדאי לנסות שוב.',
};
