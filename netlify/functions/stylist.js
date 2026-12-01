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

    // ลิสต์โมเดลสำรอง เรียงจากตัวที่ตอบไวและไม่ค่อยติด 503
    const models = [
      'gemini-flash-lite-latest',
      'gemini-flash-latest',
      'gemini-2.0-flash'
    ];

    let data = null;
    let lastStatus = 500;
    let lastError = 'Gemini API Error';

    for (const model of models) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: fullPrompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.7
            }
          })
        }
      );

      const resData = await response.json();

      if (response.ok) {
        console.log('SUCCESS WITH MODEL:', model);
        data = resData;
        break;
      }

      lastStatus = response.status;
      lastError = resData.error?.message || 'Gemini API Error';
      console.error(`MODEL ${model} FAILED (${response.status}):`, lastError);

      // ถ้าเป็น Error 400/403 (เช่น คีย์ผิด) ให้หยุดทันที ไม่ต้องลองโมเดลอื่น
      if (response.status === 400 || response.status === 403) break;
    }

    if (!data) {
      return { statusCode: lastStatus, headers, body: JSON.stringify({ error: lastError }) };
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
