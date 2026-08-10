/**
 * IndexedDB 数据存储封装
 * 
 * 数据库结构：
 * - records: 提取记录表
 * - pois: POI数据表
 * - config: 配置表
 */

const DB = {
    dbName: 'POI_Extractor_DB',
    dbVersion: 1,
    db: null,

    /**
     * 初始化数据库
     */
    init() {
        return new Promise((resolve, reject) => {
            console.log('[DB] 初始化数据库');

            const request = indexedDB.open(this.dbName, this.dbVersion);

            request.onerror = (event) => {
                console.error('[DB] 数据库打开失败:', event.target.error);
                reject(event.target.error);
            };

            request.onsuccess = (event) => {
                this.db = event.target.result;
                console.log('[DB] 数据库打开成功');
                resolve(this.db);
            };

            // 数据库版本更新时触发
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                console.log('[DB] 数据库版本更新');

                // 提取记录表
                if (!db.objectStoreNames.contains('records')) {
                    const recordStore = db.createObjectStore('records', { keyPath: 'id', autoIncrement: true });
                    recordStore.createIndex('timestamp', 'timestamp', { unique: false });
                    recordStore.createIndex('areaName', 'areaName', { unique: false });
                    console.log('[DB] 创建 records 表');
                }

                // POI数据表
                if (!db.objectStoreNames.contains('pois')) {
                    const poiStore = db.createObjectStore('pois', { keyPath: 'uid' });
                    poiStore.createIndex('recordId', 'recordId', { unique: false });
                    poiStore.createIndex('category', 'category', { unique: false });
                    poiStore.createIndex('name', 'name', { unique: false });
                    poiStore.createIndex('timestamp', 'timestamp', { unique: false });
                    console.log('[DB] 创建 pois 表');
                }

                // 配置表
                if (!db.objectStoreNames.contains('config')) {
                    const configStore = db.createObjectStore('config', { keyPath: 'key' });
                    console.log('[DB] 创建 config 表');
                }
            };
        });
    },

    /**
     * 确保数据库已初始化
     */
    async ensureDB() {
        if (!this.db) {
            await this.init();
        }
        return this.db;
    },

    // ========== 配置表操作 ==========

    /**
     * 获取配置项
     * @param {string} key - 配置键
     */
    async getConfig(key) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['config'], 'readonly');
            const store = transaction.objectStore('config');
            const request = store.get(key);

            request.onsuccess = () => {
                resolve(request.result ? request.result.value : null);
            };
            request.onerror = () => reject(request.error);
        });
    },

    /**
     * 保存配置项
     * @param {string} key - 配置键
     * @param {any} value - 配置值
     */
    async setConfig(key, value) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['config'], 'readwrite');
            const store = transaction.objectStore('config');
            const request = store.put({ key, value });

            request.onsuccess = () => {
                console.log(`[DB] 配置已保存: ${key}`);
                resolve();
            };
            request.onerror = () => reject(request.error);
        });
    },

    // ========== 提取记录操作 ==========

    /**
     * 添加提取记录
     * @param {object} record - 记录数据
     * @returns {number} 记录ID
     */
    async addRecord(record) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['records'], 'readwrite');
            const store = transaction.objectStore('records');
            const data = {
                ...record,
                timestamp: record.timestamp || Date.now()
            };
            const request = store.add(data);

            request.onsuccess = () => {
                console.log(`[DB] 提取记录已添加, ID: ${request.result}`);
                resolve(request.result);
            };
            request.onerror = () => reject(request.error);
        });
    },

    /**
     * 获取所有提取记录
     * @param {number} limit - 限制数量，0表示全部
     * @returns {Array} 记录列表（按时间倒序）
     */
    async getAllRecords(limit = 0) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['records'], 'readonly');
            const store = transaction.objectStore('records');
            const request = store.getAll();

            request.onsuccess = () => {
                let records = request.result.sort((a, b) => b.timestamp - a.timestamp);
                if (limit > 0) {
                    records = records.slice(0, limit);
                }
                resolve(records);
            };
            request.onerror = () => reject(request.error);
        });
    },

    /**
     * 获取单条记录
     * @param {number} id - 记录ID
     */
    async getRecord(id) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['records'], 'readonly');
            const store = transaction.objectStore('records');
            const request = store.get(id);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },

    /**
     * 删除提取记录
     * @param {number} id - 记录ID
     */
    async deleteRecord(id) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['records', 'pois'], 'readwrite');
            
            // 删除记录
            const recordStore = transaction.objectStore('records');
            recordStore.delete(id);

            // 删除关联的POI
            const poiStore = transaction.objectStore('pois');
            const index = poiStore.index('recordId');
            const request = index.openCursor(IDBKeyRange.only(id));

            request.onsuccess = (event) => {
                const cursor = event.target.result;
                if (cursor) {
                    cursor.delete();
                    cursor.continue();
                }
            };

            transaction.oncomplete = () => {
                console.log(`[DB] 记录已删除: ${id}`);
                resolve();
            };
            transaction.onerror = () => reject(transaction.error);
        });
    },

    // ========== POI数据操作 ==========

    /**
     * 批量添加POI（自动去重）
     * @param {Array} pois - POI数据数组
     * @param {number} recordId - 所属记录ID
     * @returns {object} { added: 新增数量, skipped: 跳过数量 }
     */
    async addPois(pois, recordId) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['pois'], 'readwrite');
            const store = transaction.objectStore('pois');
            
            let added = 0;
            let skipped = 0;
            let processed = 0;
            const total = pois.length;

            if (total === 0) {
                resolve({ added: 0, skipped: 0 });
                return;
            }

            pois.forEach(poi => {
                const uid = poi.uid || poi.id;
                if (!uid) {
                    skipped++;
                    processed++;
                    checkComplete();
                    return;
                }

                // 检查是否已存在
                const getRequest = store.get(uid);
                getRequest.onsuccess = () => {
                    if (getRequest.result) {
                        // 已存在，跳过
                        skipped++;
                    } else {
                        // 不存在，添加
                        const data = {
                            uid: uid,
                            name: poi.name || '',
                            address: poi.address || '',
                            phone: poi.phone || poi.phoneNumber || poi.tel || '',
                            category: poi.category || poi.type || '',
                            lat: poi.lat || poi.location?.lat || 0,
                            lng: poi.lng || poi.location?.lng || 0,
                            recordId: recordId,
                            timestamp: Date.now(),
                            raw: poi
                        };
                        store.add(data);
                        added++;
                    }
                    processed++;
                    checkComplete();
                };
                getRequest.onerror = () => {
                    skipped++;
                    processed++;
                    checkComplete();
                };
            });

            function checkComplete() {
                if (processed >= total) {
                    console.log(`[DB] POI批量添加完成: 新增${added}条, 跳过${skipped}条`);
                    resolve({ added, skipped });
                }
            }

            transaction.onerror = () => reject(transaction.error);
        });
    },

    /**
     * 获取指定记录的POI
     * @param {number} recordId - 记录ID
     */
    async getPoisByRecord(recordId) {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['pois'], 'readonly');
            const store = transaction.objectStore('pois');
            const index = store.index('recordId');
            const request = index.getAll(IDBKeyRange.only(recordId));

            request.onsuccess = () => {
                resolve(request.result.sort((a, b) => a.name.localeCompare(b.name)));
            };
            request.onerror = () => reject(request.error);
        });
    },

    /**
     * 获取所有POI
     */
    async getAllPois() {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['pois'], 'readonly');
            const store = transaction.objectStore('pois');
            const request = store.getAll();

            request.onsuccess = () => {
                resolve(request.result.sort((a, b) => b.timestamp - a.timestamp));
            };
            request.onerror = () => reject(request.error);
        });
    },

    /**
     * 搜索POI（按名称）
     * @param {string} keyword - 关键词
     * @param {number} recordId - 可选，限定记录ID
     */
    async searchPois(keyword, recordId = null) {
        await this.ensureDB();
        const allPois = recordId ? await this.getPoisByRecord(recordId) : await this.getAllPois();
        const kw = keyword.toLowerCase();
        return allPois.filter(poi => 
            poi.name.toLowerCase().includes(kw) ||
            poi.address.toLowerCase().includes(kw)
        );
    },

    /**
     * 按类别筛选POI
     * @param {string} category - 类别
     * @param {number} recordId - 可选，限定记录ID
     */
    async filterPoisByCategory(category, recordId = null) {
        await this.ensureDB();
        const allPois = recordId ? await this.getPoisByRecord(recordId) : await this.getAllPois();
        if (!category || category === 'all') return allPois;
        return allPois.filter(poi => 
            poi.category && poi.category.includes(category)
        );
    },

    // ========== 数据统计 ==========

    /**
     * 获取数据统计
     */
    async getStats() {
        await this.ensureDB();
        const [records, pois] = await Promise.all([
            this.getAllRecords(),
            this.getAllPois()
        ]);

        // 估算占用空间（粗略估算）
        const estimatedSize = JSON.stringify(records).length + JSON.stringify(pois).length;
        const sizeKB = (estimatedSize / 1024).toFixed(1);

        return {
            recordCount: records.length,
            poiCount: pois.length,
            sizeKB: sizeKB,
            earliestTime: records.length > 0 ? records[records.length - 1].timestamp : null,
            latestTime: records.length > 0 ? records[0].timestamp : null
        };
    },

    // ========== 导入导出 ==========

    /**
     * 导出全部数据
     * @returns {object} 完整数据对象
     */
    async exportAll() {
        await this.ensureDB();
        const [records, pois] = await Promise.all([
            this.getAllRecords(),
            this.getAllPois()
        ]);

        // 导出配置
        const configs = {};
        const ak = await this.getConfig('baidu_ak');
        if (ak) configs.baidu_ak = ak;

        return {
            version: '1.0',
            exportTime: Date.now(),
            records: records,
            pois: pois,
            config: configs
        };
    },

    /**
     * 导入数据
     * @param {object} data - 导出的数据对象
     * @returns {object} { recordsAdded, poisAdded, poisSkipped }
     */
    async importAll(data) {
        await this.ensureDB();
        
        if (!data || !data.records || !data.pois) {
            throw new Error('无效的数据格式');
        }

        let recordsAdded = 0;
        let poisAdded = 0;
        let poisSkipped = 0;

        // 导入记录（重新分配ID，避免冲突）
        const idMap = {}; // 旧ID -> 新ID
        for (const record of data.records) {
            const oldId = record.id;
            const recordCopy = { ...record };
            delete recordCopy.id;
            const newId = await this.addRecord(recordCopy);
            idMap[oldId] = newId;
            recordsAdded++;
        }

        // 导入POI，更新recordId
        for (const poi of data.pois) {
            const newRecordId = idMap[poi.recordId];
            if (newRecordId) {
                const poiCopy = { ...poi, recordId: newRecordId };
                const result = await this.addPois([poiCopy], newRecordId);
                poisAdded += result.added;
                poisSkipped += result.skipped;
            } else {
                poisSkipped++;
            }
        }

        // 导入配置
        if (data.config) {
            for (const [key, value] of Object.entries(data.config)) {
                await this.setConfig(key, value);
            }
        }

        console.log(`[DB] 导入完成: 记录${recordsAdded}条, POI新增${poisAdded}条, 跳过${poisSkipped}条`);
        return { recordsAdded, poisAdded, poisSkipped };
    },

    /**
     * 清空全部数据
     */
    async clearAll() {
        await this.ensureDB();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['records', 'pois', 'config'], 'readwrite');
            
            transaction.objectStore('records').clear();
            transaction.objectStore('pois').clear();
            transaction.objectStore('config').clear();

            transaction.oncomplete = () => {
                console.log('[DB] 全部数据已清空');
                resolve();
            };
            transaction.onerror = () => reject(transaction.error);
        });
    }
};
