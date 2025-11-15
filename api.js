const express = require('express');
const path = require('path');
const fs = require('fs').promises; // 파일 시스템 모듈(Promise 기반)
const serverless = require('serverless-http');

const app = express();
// Netlify 함수 라우터를 설정합니다. /api/ 경로로 들어오는 모든 요청을 처리합니다.
const router = express.Router();

// 배열을 무작위로 섞는 헬퍼 함수
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

let allQuizzesCache = []; // 모든 퀴즈를 저장할 캐시 변수

// 서버 시작 시 모든 퀴즈를 미리 로드하는 함수
// 함수가 처음 호출될 때 (Cold Start) 퀴즈를 로드하는 함수
async function loadAllQuizzes() {
    // 이미 캐시에 데이터가 있으면 다시 로드하지 않음 (Warm Start 활용)
    if (allQuizzesCache.length > 0) return;
    console.log('모든 퀴즈 데이터를 로딩합니다...');
    const dataDir = path.join(__dirname, 'data');
    const files = await fs.readdir(dataDir);
    const jsonFiles = files.filter(file => file.endsWith('.json') && file !== 'daily_fallback.json');

    const quizPromises = jsonFiles.map(async (file) => {
        try {
            const filePath = path.join(dataDir, file);
            const fileContent = await fs.readFile(filePath, 'utf-8');
            const themeData = JSON.parse(fileContent);
    
            if (Array.isArray(themeData)) {
                // 챕터 구조를 가진 파일과 단일 배열 구조를 모두 처리
                return themeData.flatMap(item => 
                    item.quizzes ? item.quizzes : (item.question ? [item] : [])
                );
            }
        } catch (error) {
            console.error(`'${file}' 파일 처리 중 오류 발생:`, error);
        }
        return []; // 오류 발생 시 빈 배열 반환
    });

    const allLoadedQuizzes = await Promise.all(quizPromises);
    allQuizzesCache = allLoadedQuizzes.flat();
    console.log(`총 ${allQuizzesCache.length}개의 퀴즈가 로드되었습니다.`);
}

// '/daily-quiz' API 엔드포인트 (라우터 기준)
router.get('/daily-quiz', async (req, res) => {
    // 퀴즈 데이터가 로드되었는지 확인하고, 로드되지 않았다면 로드합니다.
    await loadAllQuizzes();

    if (allQuizzesCache.length === 0) {
        return res.status(500).json({ error: '서버에서 퀴즈를 아직 준비하지 못했습니다.' });
    }
    const dailyQuizzes = shuffleArray([...allQuizzesCache]).slice(0, 10);
    res.json(dailyQuizzes);
});
// Express 앱에 라우터를 등록합니다. Netlify의 리디렉션 규칙에 따라 /api/ 로 시작됩니다.
app.use('/.netlify/functions/api', router);

// Express 앱을 서버리스 함수로 변환하여 내보냅니다.
module.exports.handler = serverless(app);