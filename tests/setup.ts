// Тест сангаа useMemoryDb()-ээр өөрөө бэлддэг: серверийн асах дараалал (жинхэнэ сан, давтан ажил) эхлэхгүй.
(globalThis as { __boot?: Promise<void> }).__boot = Promise.resolve();
