exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8'
  };

  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('ERROR: Missing GEMINI_API_KEY');
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Netlify' }) };
  }

  try {
    const { prompt, wardrobe, weather } = JSON.parse(event.body || '{}');
    if (!wardrobe || wardrobe.length === 0) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'ไม่มีเสื้อผ้าที่พร้อมใส่ในตู้' }) };
    }

    const fullPrompt = `
คุณคือ AI Fashion Stylist มืออาชีพของเว็บ CHROMA พูดจาสุภาพ เป็นกันเอง (ภาษาไทย)
1. อ่านความต้องการของผู้ใช้และสภาพอากาศ
2. เลือกไอเทมจากรายการ wardrobe ที่มีให้เท่านั้น จำนวน 2-4 ชิ้น พร้อมแมตช์เครื่องประดับ
3. ตอบกลับเป็น JSON รูปแบบนี้เท่านั้น ห้ามมีข้อความอื่นปน:
{
  "selectedIds": [ตัวเลข id ของไอเทมที่เลือก],
  "title": "ชื่อลุคสั้นๆ ไม่เกิน 6 คำ",
  "advice": "เหตุผลที่จับคู่ชุดนี้และทริคการแต่งตัว 2-3 ประโยค"
}

ความต้องการ: "${prompt || 'จัดชุดที่ใส่สบาย ดูดี เหมาะกับวันนี้'}"
สภาพอากาศ: ${weather || '29°C อากาศอุ่น'}
ตู้เสื้อผ้า: ${JSON.stringify(wardrobe)}`;

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: fullPrompt }]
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
      console.error('GEMINI API ERROR:', response.status, JSON.stringify(data));
      return { statusCode: response.status, headers, body: JSON.stringify({ error: data.error?.message || 'Gemini API Error' }) };
    }

    let rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    rawText = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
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
    console.error('SERVER CATCH ERROR:', err.message);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'AI Error: ' + err.message }) };
  }
};
