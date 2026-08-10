/**
 * 首页总览
 */

const HomePage = {
    inited: false,

    /**
     * 页面显示时调用
     */
    async onShow(params) {
        if (!this.inited) {
            this.init();
            this.inited = true;
        }
        await this.refreshData();
    },

    /**
     * 初始化页面
     */
    init() {
        console.log('[HomePage] 初始化');
    },

    /**
     * 刷新所有数据
     */
    async refreshData() {
        await Promise.all([
            this.checkMapStatus(),
            this.loadStats(),
            this.loadRecentRecords()
        ]);
    },

    /**
     * 检查地图状态
     */
    async checkMapStatus() {
        try {
            const ak = await DB.getConfig('baidu_ak');
            const iconEl = document.getElementById('home-map-status-icon');
            const textEl = document.getElementById('home-map-status-text');
            const descEl = document.getElementById('home-map-status-desc');

            if (ak) {
                iconEl.textContent = '✅';
                textEl.textContent = '已配置';
                textEl.style.color = '#34c759';
                descEl.textContent = 'AK已配置，可以正常使用';
            } else {
                iconEl.textContent = '⚠️';
                textEl.textContent = '未配置';
                textEl.style.color = '#ff9500';
                descEl.innerHTML = '请先配置AK <a href="javascript:void(0)" onclick="App.switchPage(\'settings\')" style="color: #0071e3;">去配置</a>';
            }
        } catch (e) {
            console.error('[HomePage] 检查地图状态失败:', e);
        }
    },

    /**
     * 加载统计数据
     */
    async loadStats() {
        try {
            const stats = await DB.getStats();
            
            document.getElementById('home-poi-count').textContent = stats.poiCount;
            document.getElementById('home-record-count').textContent = `共 ${stats.recordCount} 次提取`;
            document.getElementById('home-storage-size').textContent = stats.sizeKB + ' KB';
        } catch (e) {
            console.error('[HomePage] 加载统计失败:', e);
        }
    },

    /**
     * 加载最近提取记录
     */
    async loadRecentRecords() {
        try {
            const records = await DB.getAllRecords(5);
            const listEl = document.getElementById('home-recent-list');
            const emptyEl = document.getElementById('home-empty-tip');

            if (records.length === 0) {
                listEl.innerHTML = '';
                emptyEl.style.display = 'block';
                return;
            }

            emptyEl.style.display = 'none';

            let html = '';
            records.forEach((record, index) => {
                const date = new Date(record.timestamp);
                const dateStr = `${date.getMonth()+1}月${date.getDate()}日 ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
                
                html += `
                    <div style="display: flex; align-items: center; padding: 12px 0; border-bottom: ${index === records.length - 1 ? 'none' : '1px solid #f0f0f2'};">
                        <div style="width: 40px; height: 40px; background: #f0f0f2; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 18px; margin-right: 12px; flex-shrink: 0;">
                            📍
                        </div>
                        <div style="flex: 1; min-width: 0;">
                            <div style="font-size: 14px; font-weight: 500; color: #1d1d1f; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${record.areaName}
                            </div>
                            <div style="font-size: 12px; color: #86868b;">
                                ${dateStr} · ${record.category || '全部类别'}
                            </div>
                        </div>
                        <div style="text-align: right; margin-left: 12px; flex-shrink: 0;">
                            <div style="font-size: 16px; font-weight: 600; color: #0071e3;">${record.poiCount}</div>
                            <div style="font-size: 11px; color: #86868b;">条POI</div>
                        </div>
                        <button class="table-action-btn primary" style="margin-left: 12px;" onclick="HomePage.viewRecord(${record.id})">
                            查看
                        </button>
                    </div>
                `;
            });

            listEl.innerHTML = html;
        } catch (e) {
            console.error('[HomePage] 加载最近记录失败:', e);
        }
    },

    /**
     * 查看记录
     */
    viewRecord(recordId) {
        App.switchPage('data', { recordId: recordId });
    }
};
