// LocalStorage에서 기존 데이터 가져오기
let recordList = JSON.parse(localStorage.getItem('night_work_records')) || [];

// DOM 객체 참조
const calcForm = document.getElementById('calc-form');
const workDate = document.getElementById('work-date');
const startTime = document.getElementById('start-time');
const endTime = document.getElementById('end-time');
const dayWage = document.getElementById('day-wage');
const nightWage = document.getElementById('night-wage');
const recordContainer = document.getElementById('record-list');
const recordCount = document.getElementById('record-count');

// 시간 유효성 검증을 위한 정규표현식 (HH:MM 형식 검사)
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * 24시간 시간 문자열을 분(Minute) 단위로 변경하는 함수
 */
function timeToMinutes(timeStr) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
}

/**
 * 분(Minute) 단위를 HH:MM 포맷 문자열로 변환하는 함수
 */
function minutesToHHMM(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}:${minutes.toString().padStart(2, '0')}`;
}

/**
 * 전체 데이터 목록 렌더링
 */
function renderRecords() {
    recordContainer.innerHTML = '';
    recordCount.textContent = recordList.length;

    if (recordList.length === 0) {
        recordContainer.innerHTML = `<tr><td colspan="9" style="color:#999; padding:30px;">저장된 정산 내역이 없습니다.</td></tr>`;
        return;
    }

    recordList.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.date}</td>
            <td>${item.start} ~ ${item.end}</td>
            <td>${minutesToHHMM(item.totalMin)}</td>
            <td>${minutesToHHMM(item.restMin)}</td>
            <td>${minutesToHHMM(item.dayWorkMin)}</td>
            <td>${minutesToHHMM(item.nightWorkMin)}</td>
            <td style="font-weight:bold; color:#2c3e50;">${Number(item.totalPay).toLocaleString()}원</td>
            <td><span class="badge">${item.type}</span></td>
            <td><button class="delete-btn" onclick="deleteRecord(${index})">삭제</button></td>
        `;
        recordContainer.appendChild(tr);
    });
}

/**
 * 복잡한 주간/야간 시간 및 수당 계산 로직 (엑셀 알고리즘 기반)
 */
calcForm.addEventListener('submit', function(e) {
    e.preventDefault();

    // 1. 정규표현식 유효성 검증
    if (!timeRegex.test(startTime.value) || !timeRegex.test(endTime.value)) {
        alert('시간 형식을 HH:MM (예: 19:00) 구조에 맞춰 정확히 입력해주세요.');
        return;
    }

    let startMin = timeToMinutes(startTime.value);
    let endMin = timeToMinutes(endTime.value);

    // 익일 퇴근 처리 (종료 시간이 시작 시간보다 작거나 같으면 다음날로 간주하여 +1440분)
    if (endMin <= startMin) {
        endMin += 1440;
    }

    // 총 근무시간(분 단위)
    let totalMin = endMin - startMin;

    // 휴게시간 계산 (4시간마다 30분)
    let restMin = Math.floor(totalMin / 240) * 30;

    // 야간 기준점 설정 (22시 = 1320분, 익일 6시 = 1800분)
    const nightStart = 1320;
    const nightEnd = 1800;

    let rawDayMin = 0;
    let rawNightMin = 0;
    let workType = "기타";

    // 구간별 주간/야간 분리 (공유된 엑셀 수식 케이스 매칭)
    if (startMin < nightStart && endMin <= nightStart) {
        rawDayMin = endMin - startMin;
        workType = "주간만";
    } else if (startMin < nightStart && endMin > nightStart && endMin <= nightEnd) {
        rawDayMin = nightStart - startMin;
        rawNightMin = endMin - nightStart;
        workType = "주간+야간";
    } else if (startMin >= nightStart && startMin < nightEnd && endMin <= nightEnd) {
        rawDayMin = 0;
        rawNightMin = endMin - startMin;
        workType = "야간";
    } else if (startMin >= nightStart && startMin < nightEnd && endMin > nightEnd) {
        rawDayMin = endMin - nightEnd;
        rawNightMin = nightEnd - startMin;
        workType = "야간+주간";
    } else if (startMin < nightStart && endMin > nightEnd) {
        rawDayMin = (nightStart - startMin) + (endMin - nightEnd);
        rawNightMin = 480; // 야간 풀타임 (8시간)
        workType = "주간+야간+주간";
    }

    // 휴게시간 차감 (주간에서 우선 차감 후 남은 것을 야간에서 차감)
    let dayWorkMin = Math.max(0, rawDayMin - Math.min(rawDayMin, restMin));
    let restLeft = Math.max(0, restMin - rawDayMin);
    let nightWorkMin = Math.max(0, rawNightMin - restLeft);

    // 30분 단위 절사 처리 적용
    dayWorkMin = Math.floor(dayWorkMin / 30) * 30;
    nightWorkMin = Math.floor(nightWorkMin / 30) * 30;

    // 수당 계산
    const dWage = Number(dayWage.value);
    const nWage = Number(nightWage.value);
    const dayPay = Math.round((dayWorkMin * dWage) / 60);
    const nightPay = Math.round((nightWorkMin * nWage) / 60);
    const totalPay = dayPay + nightPay;

    // 데이터 객체 생성
    const newRecord = {
        date: workDate.value,
        start: startTime.value,
        end: endTime.value,
        totalMin: totalMin - restMin,
        restMin: restMin,
        dayWorkMin: dayWorkMin,
        nightWorkMin: nightWorkMin,
        totalPay: totalPay,
        type: workType
    };

    // 저장 및 UI 동기화
    recordList.push(newRecord);
    localStorage.setItem('night_work_records', JSON.stringify(recordList));
    renderRecords();
    calcForm.reset();
    
    // 기본 시급값 리셋 방지
    dayWage.value = dWage;
    nightWage.value = nWage;
});

/**
 * 내역 삭제 기능
 */
window.deleteRecord = function(index) {
    if (confirm('이 정산 내역을 삭제하시겠습니까?')) {
        recordList.splice(index, 1);
        localStorage.setItem('night_work_records', JSON.stringify(recordList));
        renderRecords();
    }
};

// 실시간 정규식 피드백 처리 추가 (인풋창 에러 안내용)
function setupTimeFeedback(inputEl, errorEl) {
    inputEl.addEventListener('input', function() {
        if (inputEl.value && !timeRegex.test(inputEl.value)) {
            errorEl.textContent = '올바른 형식(HH:MM)이 아닙니다.';
        } else {
            errorEl.textContent = '';
        }
    });
}
setupTimeFeedback(startTime, document.getElementById('start-error'));
setupTimeFeedback(endTime, document.getElementById('end-error'));

// 앱 초기화 구동
renderRecords();