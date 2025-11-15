const express = require('express');
const path = require('path');
const fs = require('fs').promises; // 파일 시스템 모듈(Promise 기반)

const app = express();
const port = 3000;

// 현재 폴더의 정적 파일(index.html, data 폴더 등)을 제공합니다.
app.use(express.static(__dirname));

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
async function loadAllQuizzes() {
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

// '/api/daily-quiz' API 엔드포인트
app.get('/api/daily-quiz', (req, res) => {
    if (allQuizzesCache.length === 0) {
        return res.status(500).json({ error: '서버에서 퀴즈를 아직 준비하지 못했습니다.' });
    }
    const dailyQuizzes = shuffleArray([...allQuizzesCache]).slice(0, 10);
    res.json(dailyQuizzes);
});

// 서버를 시작하고 퀴즈를 로드합니다.
app.listen(port, async () => {
    console.log(`퀴즈 앱 서버가 http://localhost:${port} 에서 실행 중입니다.`);
    await loadAllQuizzes();
});