const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

let state = {
    videoUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    playing: false,
    currentTime: 0,
    messages: []
};

// Standalone mobile chat page route (keeps 3-file project structure: package.json, server.js, public/index.html)
app.get('/chat', (req, res) => {
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>SyncPlayer Mobile Chat</title>
    <script src="/socket.io/socket.io.js"></script>
    <style>
        :root { --bg: #121212; --surface: #1e1e1e; --surface-light: #2c2c2c; --primary: #bb86fc; --text: #e0e0e0; --border: #333; }
        * { box-sizing: border-box; }
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: var(--bg); color: var(--text); margin: 0; padding: 0; display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
        header { padding: 12px 20px; background: var(--surface); display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); flex-shrink: 0; }
        #messages { flex: 1; overflow-y: auto; list-style: none; padding: 15px; margin: 0; display: flex; flex-direction: column; gap: 10px; }
        .msg-item { background: var(--surface-light); padding: 10px; border-radius: 8px; position: relative; user-select: none; }
        .msg-user { font-size: 0.8em; color: var(--primary); margin-bottom: 4px; font-weight: bold; }
        .msg-text { word-break: break-all; font-size: 0.95em; }
        .msg-reactions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
        .reaction-chip { background: #3d3d3d; padding: 2px 8px; border-radius: 12px; cursor: pointer; font-size: 0.8em; display: flex; align-items: center; gap: 4px; }
        .chat-input-area { padding: 12px 15px; border-top: 1px solid var(--border); background: var(--surface); display: flex; gap: 8px; flex-shrink: 0; }
        input[type="text"] { background: var(--bg); border: 1px solid var(--border); color: white; padding: 10px 12px; border-radius: 6px; flex: 1; font-size: 0.95em; outline: none; }
        button.primary-btn { background: var(--primary); color: #000; border: none; padding: 10px 18px; border-radius: 6px; cursor: pointer; font-weight: bold; }
        .emoji-picker { position: absolute; background: #252525; border: 1px solid var(--border); border-radius: 8px; padding: 6px; display: flex; gap: 6px; z-index: 50; box-shadow: 0 4px 12px rgba(0,0,0,0.5); }
        .emoji-option { cursor: pointer; font-size: 1.2em; padding: 4px; border-radius: 4px; }
    </style>
</head>
<body>
    <header>
        <strong>Mobile Chat</strong>
        <span id="myName" style="color: var(--primary); font-size: 0.9em;">Connecting...</span>
    </header>
    <ul id="messages"></ul>
    <div class="chat-input-area">
        <input type="text" id="chatMsgInput" placeholder="Type a message..." autocomplete="off" onkeypress="if(event.key==='Enter') sendMessage()">
        <button class="primary-btn" onclick="sendMessage()">Send</button>
    </div>
    <script>
        const socket = io();
        const messagesList = document.getElementById('messages');
        const chatMsgInput = document.getElementById('chatMsgInput');
        const myNameSpan = document.getElementById('myName');
        let myName = '';
        const ALL_EMOJIS = ['👍', '❤️', '😂', '🔥', '🎉', '👀', '🚀', '💩'];

        socket.on('init', ({ state, guestName }) => {
            myName = guestName;
            myNameSpan.textContent = myName;
            state.messages.forEach(addMessageToUI);
        });

        function sendMessage() {
            const text = chatMsgInput.value.trim();
            if (text) {
                socket.emit('chat', { user: myName, text });
                chatMsgInput.value = '';
            }
        }

        function addMessageToUI(msg) {
            const li = document.createElement('li');
            li.className = 'msg-item';
            li.id = \`msg-\${msg.id}\`;
            li.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                showEmojiPicker(e.clientX, e.clientY, msg.id);
            });
            updateMessageContent(li, msg);
            messagesList.appendChild(li);
            messagesList.scrollTop = messagesList.scrollHeight;
        }

        function updateMessageContent(li, msg) {
            const activeReactionsHTML = Object.entries(msg.reactions || {})
                .filter(([emoji, count]) => count > 0)
                .map(([emoji, count] ) => \`<span class="reaction-chip" onclick="sendReaction('\${msg.id}', '\${emoji}')">\${emoji} <span class="count">\${count}</span></span>\`).join('');
            li.innerHTML = \`<div class="msg-user">\${msg.user}</div><div class="msg-text">\${msg.text}</div><div class="msg-reactions">\${activeReactionsHTML}</div>\`;
        }

        socket.on('chat', addMessageToUI);

        function sendReaction(msgId, emoji) {
            socket.emit('reaction', { msgId, emoji });
        }

        socket.on('reactionUpdate', ({ msgId, reactions }) => {
            const msgEl = document.getElementById(\`msg-\${msgId}\`);
            if (msgEl) {
                const reactionsContainer = msgEl.querySelector('.msg-reactions');
                reactionsContainer.innerHTML = Object.entries(reactions)
                    .filter(([emoji, count]) => count > 0)
                    .map(([emoji, count]) => \`<span class="reaction-chip" onclick="sendReaction('\${msgId}', '\${emoji}')">\${emoji} <span class="count">\${count}</span></span>\`).join('');
            }
        });

        let activePicker = null;
        function showEmojiPicker(x, y, msgId) {
            if (activePicker) activePicker.remove();
            const picker = document.createElement('div');
            picker.className = 'emoji-picker';
            picker.style.left = \`\${x}px\`;
            picker.style.top = \`\${y}px\`;
            ALL_EMOJIS.forEach(emoji => {
                const span = document.createElement('span');
                span.className = 'emoji-option';
                span.textContent = emoji;
                span.onclick = (e) => {
                    e.stopPropagation();
                    sendReaction(msgId, emoji);
                    picker.remove();
                    activePicker = null;
                };
                picker.appendChild(span);
            });
            document.body.appendChild(picker);
            activePicker = picker;
            const closePicker = (e) => {
                if (!picker.contains(e.target)) {
                    picker.remove();
                    activePicker = null;
                    window.removeEventListener('click', closePicker);
                }
            };
            setTimeout(() => window.addEventListener('click', closePicker), 10);
        }
    </script>
</body>
</html>`);
});

io.on('connection', (socket) => {
    const guestName = `Guest_${Math.floor(Math.random() * 1000)}`;
    socket.emit('init', { state, guestName });

    socket.on('sync', (data) => {
        state.videoUrl = data.videoUrl !== undefined ? data.videoUrl : state.videoUrl;
        state.playing = data.playing !== undefined ? data.playing : state.playing;
        state.currentTime = data.currentTime !== undefined ? data.currentTime : state.currentTime;
        socket.broadcast.emit('sync', data);
    });

    socket.on('chat', (msgData) => {
        const newMessage = {
            id: Date.now() + Math.random(),
            user: msgData.user,
            text: msgData.text,
            reactions: {}
        };
        state.messages.push(newMessage);
        if (state.messages.length > 50) state.messages.shift();
        io.emit('chat', newMessage);
    });

    socket.on('reaction', ({ msgId, emoji }) => {
        const msg = state.messages.find(m => String(m.id) === String(msgId));
        if (msg) {
            if (!msg.reactions[emoji]) {
                msg.reactions[emoji] = 0;
            }
            msg.reactions[emoji]++;
            io.emit('reactionUpdate', { msgId, reactions: msg.reactions });
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
