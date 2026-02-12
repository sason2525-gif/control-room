import { GoogleGenAI } from "@google/genai";

export const generateAISummary = async (
  faults: any[], 
  planned: any[], 
  shiftInfo: any
) => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `
    פעל כבקר NOC בכיר. ערוך סיכום משמרת טכני, ממוקד ורהוט בעברית.
    
    דגשים לסיכום:
    1. אל תשתמש באמוג'ים.
    2. לכל אתר שנסגר: ציין מספר אתר, שם, זמן השבתה ומה היה הטיפול.
    3. לכל אתר פתוח: ציין סיבה, זמן השבתה וסטטוס (בטיפול בקר/טכנאי).
    4. אם קיימת תקלת חשמל עם זמן גיבוי מצברים, ציין זאת במפורש כמידע קריטי.
    5. ציין עבודות יזומות שבוצעו.
    6. ציין אירועים חריגים מתוך ההערות הכלליות.
    
    נתוני המשמרת:
    בקרים: ${shiftInfo.controllers.filter((c: any) => c).join(' ו-')}
    סוג משמרת: ${shiftInfo.shiftType}
    תאריך: ${shiftInfo.date}
    
    רשימת תקלות:
    ${faults.map(f => `- אתר ${f.siteNumber} (${f.siteName}) [${f.status === 'closed' ? 'סגור' : 'פתוח'}]: סיבה: ${f.reason}${f.isPowerIssue ? ` (חשמל, זמן גיבוי: ${f.batteryBackupTime || 'לא צוין'})` : ''}, טיפול: ${f.treatment || 'במעקב'}, זמן השבתה: ${f.downtime}`).join('\n')}
    
    עבודות יזומות:
    ${planned.map(p => `- ${p.description}`).join('\n')}
    
    אירועים נוספים: ${shiftInfo.generalNotes || 'אין'}
    
    צור סיכום רשמי ומקצועי.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    return response.text || "לא התקבל טקסט מה-AI.";
  } catch (error) {
    console.error("AI Generation Error:", error);
    return "שגיאה בתהליך ה-AI.";
  }
};