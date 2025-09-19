// RTC 回声测试 - 前端应用
// GitHub Pages 部署版本: https://bbbikngman.github.io/echobotfront
// 后端 Echo Bot 服务器: cityuantifraud.cn:49872

// 配置信息
const config = {
    appId: "d7089872c2c943b7bf758135acdd4e14", // Agora App ID
    channel: "echo-test", // 频道名称，需与后端 Echo Bot 保持一致
    token: null, // 使用临时 token 或 null（24小时有效期）
    uid: null // 自动生成用户ID
};

// 全局变量
let rtc = {
    client: null,
    localAudioTrack: null,
    remoteUsers: {}
};

// DOM 元素
const joinBtn = document.getElementById('joinBtn');
const leaveBtn = document.getElementById('leaveBtn');
const testAudioBtn = document.getElementById('testAudioBtn');
const volumeSlider = document.getElementById('volumeSlider');
const volumeValue = document.getElementById('volumeValue');
const statusDiv = document.getElementById('status');
const logsDiv = document.getElementById('logs');

// 音量控制
let currentVolume = 0.8;

// 日志函数
function addLog(message) {
    const timestamp = new Date().toLocaleTimeString();
    const logEntry = document.createElement('div');
    logEntry.textContent = `[${timestamp}] ${message}`;
    logsDiv.appendChild(logEntry);
    logsDiv.scrollTop = logsDiv.scrollHeight;
}

// 更新状态
function updateStatus(message, isConnected = false) {
    statusDiv.textContent = message;
    statusDiv.className = `status ${isConnected ? 'connected' : 'disconnected'}`;
}

// 初始化 RTC 客户端
function initRTC() {
    // 检查是否支持 Agora RTC SDK
    if (typeof AgoraRTC === 'undefined') {
        addLog('错误: Agora RTC SDK 未加载');
        alert('请确保已正确加载 Agora RTC SDK');
        return false;
    }
    
    // 创建客户端
    rtc.client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
    
    // 监听远端用户发布事件
    rtc.client.on("user-published", async (user, mediaType) => {
        addLog(`远端用户 ${user.uid} 发布了 ${mediaType}`);
        
        // 订阅远端用户
        await rtc.client.subscribe(user, mediaType);
        addLog(`已订阅用户 ${user.uid} 的 ${mediaType}`);
        
        if (mediaType === "audio") {
            // 播放远端音频（回声）
            const remoteAudioTrack = user.audioTrack;
            // 直接调用play()，不使用await
            remoteAudioTrack.play();
            remoteAudioTrack.setVolume(Math.floor(currentVolume * 100));
            addLog(`🔊 开始播放用户 ${user.uid} 的音频（回声），音量: ${Math.floor(currentVolume * 100)}%`);
        }
        
        rtc.remoteUsers[user.uid] = user;
    });
    
    // 监听远端用户取消发布事件
    rtc.client.on("user-unpublished", (user, mediaType) => {
        addLog(`远端用户 ${user.uid} 取消发布 ${mediaType}`);
        if (mediaType === "audio" && user.audioTrack) {
            user.audioTrack.stop();
        }
    });
    
    // 监听远端用户离开事件
    rtc.client.on("user-left", (user) => {
        addLog(`远端用户 ${user.uid} 离开频道`);
        delete rtc.remoteUsers[user.uid];
    });
    
    return true;
}

// 恢复音频上下文
async function resumeAudioContext() {
    try {
        // 尝试恢复音频上下文
        if (window.AudioContext || window.webkitAudioContext) {
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            if (audioContext.state === 'suspended') {
                await audioContext.resume();
                addLog('音频上下文已恢复');
            }
        }
    } catch (error) {
        addLog(`音频上下文恢复失败: ${error.message}`);
    }
}

// 加入频道
async function joinChannel() {
    try {
        // 强制恢复音频上下文以绕过autoplay限制
        await resumeAudioContext();
        
        // 检查并处理autoplay限制
        if (AgoraRTC && AgoraRTC.checkAutoplayFailure) {
            await AgoraRTC.checkAutoplayFailure();
        }
        
        addLog('正在初始化 RTC 客户端...');
        
        if (!initRTC()) {
            return;
        }
        
        addLog('正在加入频道...');
        updateStatus('连接中...');
        
        // 加入频道
        const uid = await rtc.client.join(config.appId, config.channel, config.token, config.uid);
        addLog(`成功加入频道，用户ID: ${uid}`);
        
        // 创建本地音频轨道
        addLog('正在创建本地音频轨道...');
        rtc.localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack();
        addLog('本地音频轨道创建成功');
        
        // 发布本地音频轨道
        addLog('正在发布本地音频轨道...');
        await rtc.client.publish([rtc.localAudioTrack]);
        addLog('本地音频轨道发布成功');
        
        // 更新UI状态
        updateStatus(`已连接到频道: ${config.channel}`, true);
        joinBtn.disabled = true;
        leaveBtn.disabled = false;
        
        addLog('🎉 成功加入频道！开始说话测试回声效果...');
        addLog('💡 提示: 对着麦克风说话，需要后端Echo Bot运行才能听到回声');
        addLog('🔧 如果听不到声音，请确保: 1) 后端Echo Bot已启动 2) 麦克风权限已授予 3) 音量设置正确');
        
    } catch (error) {
        addLog(`加入频道失败: ${error.message}`);
        updateStatus('连接失败');
        console.error('Join channel error:', error);
    }
}

// 离开频道
async function leaveChannel() {
    try {
        addLog('正在离开频道...');
        
        // 停止并关闭本地音频轨道
        if (rtc.localAudioTrack) {
            rtc.localAudioTrack.stop();
            rtc.localAudioTrack.close();
            rtc.localAudioTrack = null;
            addLog('本地音频轨道已关闭');
        }
        
        // 离开频道
        if (rtc.client) {
            await rtc.client.leave();
            addLog('已离开频道');
        }
        
        // 清理远端用户
        rtc.remoteUsers = {};
        
        // 更新UI状态
        updateStatus('未连接');
        joinBtn.disabled = false;
        leaveBtn.disabled = true;
        
        addLog('✅ 成功离开频道');
        
    } catch (error) {
        addLog(`离开频道失败: ${error.message}`);
        console.error('Leave channel error:', error);
    }
}

// 音频测试功能
async function testAudio() {
    try {
        addLog('🔍 检查回声测试状态...');
        
        if (!rtc.client || !rtc.localAudioTrack) {
            addLog('❌ 请先加入频道再进行回声测试');
            return;
        }
        
        const remoteUserCount = Object.keys(rtc.remoteUsers).length;
        if (remoteUserCount === 0) {
            addLog('❌ 没有检测到Echo Bot，请确保后端Echo Bot已启动');
            addLog('💡 提示: 只有Echo Bot在线时才能听到真正的回声');
        } else {
            addLog(`✅ 检测到 ${remoteUserCount} 个远端用户（Echo Bot）`);
            addLog('🎤 请对着麦克风说话，您应该能听到回声');
            addLog('🔧 如果听不到回声，请检查: 1) 麦克风权限 2) 音量设置 3) Echo Bot状态');
        }
        
    } catch (error) {
        addLog(`回声测试检查失败: ${error.message}`);
    }
}

// 更新音量
function updateVolume() {
    currentVolume = volumeSlider.value / 100;
    volumeValue.textContent = volumeSlider.value + '%';
    
    // 更新所有远程音频轨道的音量
    Object.values(rtc.remoteUsers).forEach(user => {
        if (user.audioTrack) {
            user.audioTrack.setVolume(Math.floor(currentVolume * 100));
        }
    });
}

// 事件监听器
joinBtn.addEventListener('click', joinChannel);
leaveBtn.addEventListener('click', leaveChannel);
testAudioBtn.addEventListener('click', testAudio);
volumeSlider.addEventListener('input', updateVolume);

// 页面加载完成
addLog('页面加载完成，等待操作...');
addLog(`频道名称: ${config.channel}`);
addLog(`App ID: ${config.appId}`);

// 检查浏览器兼容性
if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    addLog('⚠️ 警告: 当前浏览器不支持音频采集');
    updateStatus('浏览器不兼容');
} else {
    addLog('✅ 浏览器兼容性检查通过');
}

// 动态加载 Agora RTC SDK
function loadAgoraSDK() {
    return new Promise((resolve, reject) => {
        if (typeof AgoraRTC !== 'undefined') {
            resolve();
            return;
        }
        
        const script = document.createElement('script');
        script.src = 'https://download.agora.io/sdk/release/AgoraRTC_N-4.22.2.js';
        script.onload = () => {
            addLog('✅ Agora RTC SDK 加载成功');
            resolve();
        };
        script.onerror = () => {
            addLog('❌ Agora RTC SDK 加载失败');
            reject(new Error('Failed to load Agora RTC SDK'));
        };
        document.head.appendChild(script);
    });
}

// 页面初始化
window.addEventListener('load', async () => {
    try {
        addLog('正在加载 Agora RTC SDK...');
        await loadAgoraSDK();
        addLog('🚀 应用初始化完成，可以开始测试');
    } catch (error) {
        addLog(`初始化失败: ${error.message}`);
        updateStatus('初始化失败');
    }
});