import 'dotenv/config';

// ---------- בדיקת משתני סביבה ----------
const required = [
  'ANTHROPIC_API_KEY',
  'WHATSAPP_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'RECIPIENT_PHONE_NUMBER',
];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`חסר משתנה סביבה: ${key}`);
    process.exit(1);
  }
}

const {
  ANTHROPIC_API_KEY,
  WHATSAPP_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID,
  RECIPIENT_PHONE_NUMBER,
  KIDS_AGES = '5 ו-8',
  FAMILY_LOCATION = 'מרכז הארץ',
} = process.env;

// ---------- שלב 1: ייצור התוכן דרך Claude (עם חיפוש אינטרנט) ----------
async function generateWeekendIdeas() {
  const prompt = `תן לי 4-5 רעיונות לפעילויות סופ"ש עם ילדים בגילאי ${KIDS_AGES} ועם ההורים, ` +
    `באזור ${FAMILY_LOCATION}. תתמקד בטבע, חיות, אתגרים או למידה - לא קניונים או מסכים. ` +
    `לכל רעיון תוסיף פתרון אוכל קצר (פיקניק או מקום קרוב). ` +
    `כתוב בעברית, בפורמט קצר וקריא לוואטסאפ, עם אימוג'ים מתאימים, בלי הקדמות ובלי סיכום בסוף - רק הרשימה.`;

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-5',
      max_tokens: 4096,
      tools: [{ type: 'web_search_20250305', name: 'web_search' }],
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${errText}`);
  }

  const data = await response.json();

  const text = data.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('Claude לא החזיר טקסט תקין');
  }

  return text;
}

// ---------- שלב 2: שליחת ההודעה ב-WhatsApp ----------
async function sendWhatsAppMessage(text) {
  const url = `https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`;

  const header = `🎈 *אופציות לסופ"ש* 🎈\n\n`;
  const fullMessage = header + text;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: RECIPIENT_PHONE_NUMBER,
      type: 'text',
      text: { body: fullMessage, preview_url: false },
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    console.error('שגיאה בשליחת WhatsApp:', JSON.stringify(result, null, 2));
    throw new Error('שליחת ההודעה נכשלה');
  }

  console.log('✅ ההודעה נשלחה בהצלחה:', JSON.stringify(result, null, 2));
}

// ---------- הרצה ----------
(async () => {
  try {
    console.log('מייצר רעיונות לסופ"ש...');
    const ideas = await generateWeekendIdeas();
    console.log('התקבל תוכן, שולח ב-WhatsApp...');
    await sendWhatsAppMessage(ideas);
  } catch (err) {
    console.error('❌ הבוט נכשל:', err.message);
    process.exit(1);
  }
})();
