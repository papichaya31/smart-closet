exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Netlify' })
    };
  }

  try {
    const { prompt, wardrobe, weather } = JSON.parse(event.body || '{}');

    if (!wardrobe || wardrobe.length === 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'ไม่มีเสื้อผ้าที่พร้อมใส่ในตู้' })
      };
    }

    const systemInstruction = `
คุณคือ AI Fashion Stylist มืออาชีพของเว็บ CHROMA พูดจาสุภาพ เป็นกันเอง สไตล์เพื่อนช่วยแต่งตัว (ภาษาไทย)
หน้าที่ของคุณ:
1. อ่านความต้องการของผู้ใช้และสภาพอากาศ
2. เลือกไอเทมจากรายการ wardrobe ที่มีให้เท่านั้น (ห้ามแต่งไอเทมเพิ่มเอง) จำนวน 2 ถึง 4 ชิ้น โดยจับคู่เสื้อผ้าหลัก (เสื้อ+กางเกง/กระโปรง หรือ เดรส + รองเท้า) และแมตช์เครื่องประดับ (หมวก/สร้อยคอ/ต่างหู/กำไล) ให้เข้ากัน
3. ตอบกลับเป็น JSON รูปแบบนี้เท่านั้น:
{
  "selectedIds": [ตัวเลข id ของไอเทมที่เลือก],
  "title": "ชื่อลุคสั้นๆ เก๋ๆ ไม่เกิน 6 คำ",
  "advice": "เหตุผลที่จับคู่ชุดนี้และทริคการแต่งตัวให้เข้ากับโจทย์ ความยาว 2-3 ประโยค"
}
`;

    const userContent = `
ความต้องการของผู้ใช้: "${prompt || 'จัดชุดที่ใส่สบาย ดูดี เหมาะกับวันนี้'}"
สภาพอากาศวันนี้: ${weather || '29°C อากาศอุ่น'}
รายการเสื้อผ้าและเครื่องประดับที่พร้อมใส่ในตู้:
${JSON.stringify(wardrobe, null, 2)}
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: systemInstruction + '\n' + userContent }]
            }
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.7
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        statusCode: response.status,
        headers,
        body: JSON.stringify({ error: data.error?.message || 'Gemini API Error' })
      };
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        selectedIds: Array.isArray(parsed.selectedIds) ? parsed.selectedIds : [],
        title: parsed.title || 'ลุคแนะนำโดย Gemini AI',
        advice: parsed.advice || 'คัดสรรไอเทมในตู้ให้เข้ากับโจทย์ของคุณเรียบร้อยแล้วครับ'
      })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'เกิดข้อผิดพลาดในการเชื่อมต่อ AI: ' + err.message })
    };
  }
};
