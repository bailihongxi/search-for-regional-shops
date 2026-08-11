/**
 * 数据与设置页
 */

const SettingsPage = {
    inited: false,
    akVisible: false,
    amapKeyVisible: false,
    amapSecurityVisible: false,

    /**
     * 页面显示时调用
     */
    async onShow(params) {
        if (!this.inited) {
            this.init();
            this.inited = true;
        }
        await this.refreshStats();
        await this.loadAK();
        await this.loadAMapConfig();
    },

    /**
     * 初始化页面
     */
    init() {
        console.log('[SettingsPage] 初始化');
        this.bindEvents();
    },

    /**
     * 绑定事件
     */
    bindEvents() {
        // AK显示/隐藏切换
        document.getElementById('settings-ak-toggle').addEventListener('click', () => {
            this.toggleAKVisibility();
        });

        // 保存AK
        document.getElementById('settings-save-ak').addEventListener('click', () => {
            this.saveAK();
        });

        // 测试AK
        document.getElementById('settings-test-ak').addEventListener('click', () => {
            this.testAK();
        });

        // 高德Key显示/隐藏切换
        document.getElementById('settings-amap-key-toggle').addEventListener('click', () => {
            this.toggleAMapKeyVisibility();
        });

        // 高德安全密钥显示/隐藏切换
        document.getElementById('settings-amap-security-toggle').addEventListener('click', () => {
            this.toggleAMapSecurityVisibility();
        });

        // 保存高德配置
        document.getElementById('settings-save-amap').addEventListener('click', () => {
            this.saveAMapConfig();
        });

        // 测试高德配置
        document.getElementById('settings-test-amap').addEventListener('click', () => {
            this.testAMapConfig();
        });

        // 导出JSON
        document.getElementById('settings-export-json').addEventListener('click', () => {
            this.exportJSON();
        });

        // 导出CSV
        document.getElementById('settings-export-csv').addEventListener('click', () => {
            this.exportCSV();
        });

        // 导入数据
        document.getElementById('settings-import').addEventListener('click', () => {
            document.getElementById('settings-import-file').click();
        });

        // 导入文件选择
        document.getElementById('settings-import-file').addEventListener('change', (e) => {
            this.importData(e.target.files[0]);
            e.target.value = ''; // 重置，允许重复选择同一文件
        });

        // 清空数据
        document.getElementById('settings-clear').addEventListener('click', () => {
            this.clearAllData();
        });
    },

    /**
     * 加载已保存的AK
     */
    async loadAK() {
        const ak = await DB.getConfig('baidu_ak');
        if (ak) {
            document.getElementById('settings-ak').value = ak;
            this.updateAKStatus('已保存', 'success');
        } else {
            this.updateAKStatus('未配置', 'warning');
        }
    },

    /**
     * 切换AK显示/隐藏
     */
    toggleAKVisibility() {
        const input = document.getElementById('settings-ak');
        const toggle = document.getElementById('settings-ak-toggle');
        this.akVisible = !this.akVisible;
        input.type = this.akVisible ? 'text' : 'password';
        toggle.textContent = this.akVisible ? '🙈' : '👁️';
    },

    /**
     * 保存AK
     */
    async saveAK() {
        const ak = document.getElementById('settings-ak').value.trim();
        if (!ak) {
            UI.toast('请输入AK', 'warning');
            return;
        }

        try {
            await DB.setConfig('baidu_ak', ak);
            UI.toast('AK保存成功', 'success');
            this.updateAKStatus('已保存', 'success');
        } catch (e) {
            UI.toast('保存失败: ' + e.message, 'error');
        }
    },

    /**
     * 测试AK连接
     */
    async testAK() {
        const ak = document.getElementById('settings-ak').value.trim();
        if (!ak) {
            UI.toast('请先输入AK', 'warning');
            return;
        }

        this.updateAKStatus('测试中...', 'warning');

        try {
            // 通过加载百度地图API来测试AK是否有效
            const result = await this.testBaiduAK(ak);
            if (result.success) {
                this.updateAKStatus('连接成功', 'success');
                UI.toast('AK测试成功', 'success');
            } else {
                this.updateAKStatus('连接失败: ' + result.message, 'error');
                UI.toast('AK测试失败: ' + result.message, 'error');
            }
        } catch (e) {
            this.updateAKStatus('测试失败', 'error');
            UI.toast('测试失败: ' + e.message, 'error');
        }
    },

    /**
     * 测试百度AK有效性
     */
    testBaiduAK(ak) {
        return new Promise((resolve) => {
            // 创建一个script标签来加载百度地图API
            const script = document.createElement('script');
            script.src = `https://api.map.baidu.com/api?v=3.0&ak=${ak}&callback=baiduMapTestCallback`;
            
            let timeoutId;
            let completed = false;

            // 成功回调
            window.baiduMapTestCallback = function() {
                if (completed) return;
                completed = true;
                clearTimeout(timeoutId);
                script.remove();
                delete window.baiduMapTestCallback;
                // 清理创建的BMap对象（如果是测试用的）
                resolve({ success: true });
            };

            // 错误处理
            script.onerror = function() {
                if (completed) return;
                completed = true;
                clearTimeout(timeoutId);
                script.remove();
                delete window.baiduMapTestCallback;
                resolve({ success: false, message: '加载失败，请检查AK是否正确' });
            };

            // 超时处理
            timeoutId = setTimeout(() => {
                if (completed) return;
                completed = true;
                script.remove();
                delete window.baiduMapTestCallback;
                resolve({ success: false, message: '请求超时' });
            }, 10000);

            document.head.appendChild(script);
        });
    },

    /**
     * 加载已保存的高德配置
     */
    async loadAMapConfig() {
        const key = await DB.getConfig('amap_key');
        const security = await DB.getConfig('amap_security');
        if (key) {
            document.getElementById('settings-amap-key').value = key;
        }
        if (security) {
            document.getElementById('settings-amap-security').value = security;
        }
        if (key && security) {
            this.updateAMapStatus('已保存', 'success');
        } else {
            this.updateAMapStatus('未配置', 'warning');
        }
    },

    /**
     * 切换高德Key显示/隐藏
     */
    toggleAMapKeyVisibility() {
        const input = document.getElementById('settings-amap-key');
        const toggle = document.getElementById('settings-amap-key-toggle');
        this.amapKeyVisible = !this.amapKeyVisible;
        input.type = this.amapKeyVisible ? 'text' : 'password';
        toggle.textContent = this.amapKeyVisible ? '🙈' : '👁️';
    },

    /**
     * 切换高德安全密钥显示/隐藏
     */
    toggleAMapSecurityVisibility() {
        const input = document.getElementById('settings-amap-security');
        const toggle = document.getElementById('settings-amap-security-toggle');
        this.amapSecurityVisible = !this.amapSecurityVisible;
        input.type = this.amapSecurityVisible ? 'text' : 'password';
        toggle.textContent = this.amapSecurityVisible ? '🙈' : '👁️';
    },

    /**
     * 保存高德配置
     */
    async saveAMapConfig() {
        const key = document.getElementById('settings-amap-key').value.trim();
        const security = document.getElementById('settings-amap-security').value.trim();
        if (!key || !security) {
            UI.toast('请输入高德Key和安全密钥', 'warning');
            return;
        }

        try {
            await DB.setConfig('amap_key', key);
            await DB.setConfig('amap_security', security);
            UI.toast('高德配置保存成功', 'success');
            this.updateAMapStatus('已保存', 'success');
        } catch (e) {
            UI.toast('保存失败: ' + e.message, 'error');
        }
    },

    /**
     * 测试高德配置
     */
    async testAMapConfig() {
        const key = document.getElementById('settings-amap-key').value.trim();
        const security = document.getElementById('settings-amap-security').value.trim();
        if (!key || !security) {
            UI.toast('请先输入高德Key和安全密钥', 'warning');
            return;
        }

        this.updateAMapStatus('测试中...', 'warning');

        try {
            const result = await this.testAMapKey(key, security);
            if (result.success) {
                this.updateAMapStatus('连接成功', 'success');
                UI.toast('高德配置测试成功', 'success');
            } else {
                this.updateAMapStatus('连接失败: ' + result.message, 'error');
                UI.toast('高德配置测试失败: ' + result.message, 'error');
            }
        } catch (e) {
            this.updateAMapStatus('测试失败', 'error');
            UI.toast('测试失败: ' + e.message, 'error');
        }
    },

    /**
     * 测试高德Key有效性
     */
    testAMapKey(key, security) {
        return new Promise((resolve) => {
            window._AMapSecurityConfig = {
                securityJsCode: security
            };

            const script = document.createElement('script');
            script.src = `https://webapi.amap.com/maps?v=2.0&key=${key}&plugin=AMap.Scale`;

            let timeoutId;
            let completed = false;

            script.onload = function() {
                if (completed) return;
                completed = true;
                clearTimeout(timeoutId);
                script.remove();
                resolve({ success: true });
            };

            script.onerror = function() {
                if (completed) return;
                completed = true;
                clearTimeout(timeoutId);
                script.remove();
                resolve({ success: false, message: '加载失败，请检查Key和安全密钥是否正确' });
            };

            timeoutId = setTimeout(() => {
                if (completed) return;
                completed = true;
                script.remove();
                resolve({ success: false, message: '请求超时' });
            }, 10000);

            document.head.appendChild(script);
        });
    },

    /**
     * 更新高德配置状态显示
     */
    updateAMapStatus(text, type) {
        const el = document.getElementById('settings-amap-status');
        el.textContent = text;
        el.className = '';
        if (type === 'success') {
            el.classList.add('text-success');
        } else if (type === 'error') {
            el.classList.add('text-error');
        } else if (type === 'warning') {
            el.classList.add('text-warning');
        }
    },

    /**
     * 更新AK状态显示
     */
    updateAKStatus(text, type) {
        const el = document.getElementById('settings-ak-status');
        el.textContent = text;
        el.className = '';
        if (type === 'success') {
            el.classList.add('text-success');
        } else if (type === 'error') {
            el.classList.add('text-error');
        } else if (type === 'warning') {
            el.classList.add('text-warning');
        }
    },

    /**
     * 刷新数据统计
     */
    async refreshStats() {
        try {
            const stats = await DB.getStats();
            document.getElementById('stats-record-count').textContent = stats.recordCount;
            document.getElementById('stats-poi-count').textContent = stats.poiCount;
            document.getElementById('stats-size').textContent = stats.sizeKB + ' KB';
            document.getElementById('stats-latest').textContent = stats.latestTime 
                ? ExportUtil.formatDate(stats.latestTime) 
                : '-';
        } catch (e) {
            console.error('[SettingsPage] 刷新统计失败:', e);
        }
    },

    /**
     * 导出JSON
     */
    async exportJSON() {
        try {
            const data = await DB.exportAll();
            const filename = `poi_backup_${this.getDateStr()}.json`;
            ExportUtil.exportJSON(data, filename);
            UI.toast('导出成功', 'success');
        } catch (e) {
            UI.toast('导出失败: ' + e.message, 'error');
        }
    },

    /**
     * 导出CSV
     */
    async exportCSV() {
        try {
            const pois = await DB.getAllPois();
            const columns = [
                { key: 'name', label: '名称' },
                { key: 'address', label: '地址' },
                { key: 'category', label: '类别' },
                { key: 'lat', label: '纬度' },
                { key: 'lng', label: '经度' },
                { key: 'timestamp', label: '提取时间' }
            ];
            // 格式化时间
            const data = pois.map(p => ({
                ...p,
                timestamp: ExportUtil.formatDate(p.timestamp)
            }));
            const filename = `poi_data_${this.getDateStr()}.csv`;
            ExportUtil.exportCSV(data, columns, filename);
            UI.toast('导出成功', 'success');
        } catch (e) {
            UI.toast('导出失败: ' + e.message, 'error');
        }
    },

    /**
     * 导入数据
     */
    async importData(file) {
        if (!file) return;

        try {
            const text = await file.text();
            const data = JSON.parse(text);
            
            UI.confirm(
                '确认导入',
                `即将从 ${file.name} 导入数据，导入后会与现有数据合并（重复数据自动跳过）。是否继续？`,
                async () => {
                    try {
                        const result = await DB.importAll(data);
                        UI.toast(`导入完成：新增${result.poisAdded}条POI，跳过${result.poisSkipped}条`, 'success');
                        this.refreshStats();
                    } catch (e) {
                        UI.toast('导入失败: ' + e.message, 'error');
                    }
                }
            );
        } catch (e) {
            UI.toast('文件解析失败: ' + e.message, 'error');
        }
    },

    /**
     * 清空全部数据
     */
    clearAllData() {
        UI.confirm(
            '⚠️ 确认清空',
            '此操作将删除所有提取记录和POI数据，且无法恢复。建议先导出备份。确定要清空吗？',
            async () => {
                try {
                    await DB.clearAll();
                    UI.toast('数据已清空', 'success');
                    this.refreshStats();
                } catch (e) {
                    UI.toast('清空失败: ' + e.message, 'error');
                }
            }
        );
    },

    /**
     * 获取日期字符串
     */
    getDateStr() {
        const d = new Date();
        return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
    }
};
