const { GoogleGenerativeAI } = require("@google/generative-ai");
const fs = require('fs');
const path = require('path');

/**
 * 배열을 무작위로 섞는 헬퍼 함수
 */
function shuffleArray(array) {
    const newArr = [...array]; // 원본 배열을 변경하지 않기 위해 복사
    for (let i = newArr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
    }
    return newArr;
}

/**
 * 로컬 JSON 파일에서 퀴즈를 읽어와 무작위로 10개를 반환하는 대체 함수
 */
function getFallbackQuizzes() {
    console.log("Using fallback quizzes from daily_fallback.json.");
    const fallbackFilePath = path.resolve(__dirname, '../../data/daily_fallback.json');
    const fileContent = fs.readFileSync(fallbackFilePath, 'utf-8');
    const allQuizzes = JSON.parse(fileContent);
    return shuffleArray(allQuizzes).slice(0, 10);
}

exports.handler = async function(event, context) {
    // 1. Gemini API를 통해 퀴즈 생성 시도
    try {
        if (!process.env.GEMINI_API_KEY) {
            throw new Error("GEMINI_API_KEY is not set.");
        }
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({ model: "gemini-pro" });

        const prompt = `
        당신은 상식 퀴즈를 만드는 유용한 어시스턴트입니다.
        오늘의 상식 퀴즈 10개를 생성해주세요. 주제는 역사, 과학, 문화, 시사 등 다양하게 포함해주세요.
        결과는 반드시 유효한 JSON 배열 형태로만 제공해야 합니다. 각 객체는 "question", "options"(4개의 문자열 배열), "answer"(options 중 하나), "explanation"(정답에 대한 1~2문장의 설명) 키를 가져야 합니다.
        JSON 배열 외에 다른 텍스트, 주석, 마크다운(\`\`\`json)을 포함하지 마세요. 전체 응답이 JSON.parse()로 파싱 가능해야 합니다.
        `;

        const result = await model.generateContent(prompt);
        const response = await result.response;

        if (!response.candidates || response.candidates.length === 0 || !response.candidates[0].content) {
            throw new Error("Gemini API returned no content. The response may have been blocked due to safety settings or other reasons.");
        }

        let text = response.text();
        
        // Gemini API가 ```json ... ``` 형식으로 응답하는 경우가 있으므로, 순수 JSON만 추출합니다.
        const jsonMatch = text.match(/```(?:json)?([\s\S]*?)```/);
        if (jsonMatch && jsonMatch[1]) {
            text = jsonMatch[1].trim();
        }

        const dailyQuizzes = JSON.parse(text);

        if (!Array.isArray(dailyQuizzes) || dailyQuizzes.length === 0) {
            throw new Error("Gemini API did not return a valid quiz array.");
        }

        return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dailyQuizzes),
        };

    } catch (error) {
        console.error("Gemini API call failed, using fallback:", error);
        
        // 2. Gemini API 실패 시, 로컬 파일에서 퀴즈를 가져오는 대체 로직 실행
        try {
            const fallbackQuizzes = getFallbackQuizzes();
            return {
                statusCode: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fallbackQuizzes),
            };
        } catch (fallbackError) {
            console.error("Fallback quiz loading also failed:", fallbackError);
            return { 
                statusCode: 500, 
                body: JSON.stringify({ error: 'Failed to load quizzes from both API and local files.' }) 
            };
        }
    }
};
