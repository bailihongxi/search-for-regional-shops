/**
 * 数据管理页
 */

const DataPage = {
    inited: false,
    currentRecordId: null,
    allRecords: [],
    currentPois: [],
    searchKeyword: '',
    categoryFilter: 'all',

    /**
     * 页面显示时调用
     */
    async onShow(params) {
        if (!this.inited) {
            this.init();
            this.inited = true;
        }

        // 如果有指定记录ID，选中该记录
        if (params && params.recordId) {
            this.currentRecordId = params.recordId;
        }

        await this.loadRecords();
    },

    /**
     * 初始化页面
     */
    init() {
        console.log('[DataPage] 初始化');
        this.bindEvents();
    },

    /**
     * 绑定事件
     */
    bindEvents() {
        // 搜索框
        document.getElementById('data-search').addEventListener('input', (e) => {
            this.searchKeyword = e.target.value.trim();
            this.filterAndRenderPois();
        });

        // 类别筛选
        document.getElementById('data-category-filter').addEventListener('change', (e) => {
            this.categoryFilter = e.target.value;
            this.filterAndRenderPois();
        });

        // 导出按钮
        document.getElementById('data-export-btn').addEventListener('click', () => {
            this.exportCurrent();
        });

        // 删除按钮
        document.getElementById('data-delete-btn').addEventListener('click', () => {
            this.deleteCurrentRecord();
        });
    },

    /**
     * 加载提取记录列表
     */
    async loadRecords() {
        try {
            this.allRecords = await DB.getAllRecords();
            this.renderRecordList();

            // 如果有选中的记录，加载其POI
            if (this.currentRecordId) {
                await this.loadPois(this.currentRecordId);
            } else if (this.allRecords.length > 0) {
                // 默认选中第一条
                await this.loadPois(this.allRecords[0].id);
            } else {
                this.showEmptyState();
            }
        } catch (e) {
            console.error('[DataPage] 加载记录失败:', e);
            UI.toast('加载数据失败', 'error');
        }
    },

    /**
     * 渲染记录列表（按日期分组）
     */
    renderRecordList() {
        const container = document.getElementById('data-record-list');
        
        if (this.allRecords.length === 0) {
            container.innerHTML = `
                <div class="empty-state" style="padding: 30px 16px;">
                    <div class="empty-state-icon">📭</div>
                    <div class="empty-state-desc">暂无提取记录</div>
                </div>
            `;
            return;
        }

        // 按日期分组
        const groups = {};
        this.allRecords.forEach(record => {
            const date = new Date(record.timestamp);
            const dateStr = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
            if (!groups[dateStr]) {
                groups[dateStr] = [];
            }
            groups[dateStr].push(record);
        });

        let html = '';
        for (const [date, records] of Object.entries(groups)) {
            html += `<div class="record-group-title">${date}</div>`;
            records.forEach(record => {
                const isActive = record.id === this.currentRecordId;
                const time = new Date(record.timestamp);
                const timeStr = `${String(time.getHours()).padStart(2,'0')}:${String(time.getMinutes()).padStart(2,'0')}`;
                
                html += `
                    <div class="record-item ${isActive ? 'active' : ''}" data-id="${record.id}">
                        <div class="record-item-name">${record.areaName}</div>
                        <div class="record-item-meta">
                            <span>${timeStr} · ${record.category || '全部'}</span>
                            <span class="record-item-count">${record.poiCount}条</span>
                        </div>
                    </div>
                `;
            });
        }

        container.innerHTML = html;

        // 绑定点击事件
        container.querySelectorAll('.record-item').forEach(item => {
            item.addEventListener('click', () => {
                const id = parseInt(item.dataset.id);
                this.loadPois(id);
            });
        });
    },

    /**
     * 加载指定记录的POI
     */
    async loadPois(recordId) {
        this.currentRecordId = recordId;
        this.renderRecordList(); // 更新选中状态

        try {
            this.currentPois = await DB.getPoisByRecord(recordId);
            this.filterAndRenderPois();
        } catch (e) {
            console.error('[DataPage] 加载POI失败:', e);
            UI.toast('加载POI失败', 'error');
        }
    },

    /**
     * 筛选并渲染POI
     */
    filterAndRenderPois() {
        let filtered = [...this.currentPois];

        // 关键词搜索
        if (this.searchKeyword) {
            const kw = this.searchKeyword.toLowerCase();
            filtered = filtered.filter(poi => 
                poi.name.toLowerCase().includes(kw) ||
                poi.address.toLowerCase().includes(kw) ||
                (poi.phone && poi.phone.toLowerCase().includes(kw))
            );
        }

        // 类别筛选
        if (this.categoryFilter !== 'all') {
            filtered = filtered.filter(poi => 
                poi.category && poi.category.includes(this.categoryFilter)
            );
        }

        this.renderPoiTable(filtered);
    },

    /**
     * 渲染POI表格
     */
    renderPoiTable(pois) {
        const tbody = document.getElementById('data-poi-tbody');
        const emptyEl = document.getElementById('data-empty');
        const tableEl = document.getElementById('data-poi-table');

        if (pois.length === 0) {
            tbody.innerHTML = '';
            tableEl.style.display = 'none';
            emptyEl.style.display = 'block';
            return;
        }

        tableEl.style.display = 'table';
        emptyEl.style.display = 'none';

        let html = '';
        pois.forEach((poi, index) => {
            html += `
                <tr>
                    <td>${index + 1}</td>
                    <td style="font-weight: 500; color: #1d1d1f;">${poi.name}</td>
                    <td style="color: #86868b;">${poi.address || '-'}</td>
                    <td style="color: #0071e3;">${poi.phone || '-'}</td>
                    <td>
                        <span style="background: #f0f0f2; padding: 2px 8px; border-radius: 4px; font-size: 12px;">
                            ${poi.category || '-'}
                        </span>
                    </td>
                    <td style="font-family: monospace; font-size: 12px; color: #86868b;">
                        ${poi.lat.toFixed(4)}, ${poi.lng.toFixed(4)}
                    </td>
                    <td>
                        <button class="table-action-btn primary" onclick="DataPage.locateOnMap('${poi.uid}')">定位</button>
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    },

    /**
     * 在地图上定位
     */
    locateOnMap(uid) {
        const poi = this.currentPois.find(p => p.uid === uid);
        if (poi) {
            App.switchPage('map', { lng: poi.lng, lat: poi.lat });
        }
    },

    /**
     * 导出当前数据
     */
    async exportCurrent() {
        if (!this.currentRecordId) {
            UI.toast('请先选择一条记录', 'warning');
            return;
        }

        try {
            const pois = await DB.getPoisByRecord(this.currentRecordId);
            const record = await DB.getRecord(this.currentRecordId);
            
            const columns = [
                { key: 'name', label: '名称' },
                { key: 'address', label: '地址' },
                { key: 'phone', label: '电话' },
                { key: 'category', label: '店铺类型' },
                { key: 'lat', label: '纬度' },
                { key: 'lng', label: '经度' },
                { key: 'timestamp', label: '提取时间' }
            ];
            
            const data = pois.map(p => ({
                ...p,
                timestamp: ExportUtil.formatDate(p.timestamp)
            }));
            
            const filename = `poi_${record.areaName}_${this.getDateStr()}.csv`;
            ExportUtil.exportCSV(data, columns, filename);
            UI.toast('导出成功', 'success');
        } catch (e) {
            UI.toast('导出失败: ' + e.message, 'error');
        }
    },

    /**
     * 删除当前记录
     */
    deleteCurrentRecord() {
        if (!this.currentRecordId) {
            UI.toast('请先选择一条记录', 'warning');
            return;
        }

        UI.confirm(
            '确认删除',
            '确定要删除这条提取记录吗？关联的POI数据也会被删除，且无法恢复。',
            async () => {
                try {
                    await DB.deleteRecord(this.currentRecordId);
                    UI.toast('删除成功', 'success');
                    this.currentRecordId = null;
                    this.currentPois = [];
                    await this.loadRecords();
                } catch (e) {
                    UI.toast('删除失败: ' + e.message, 'error');
                }
            }
        );
    },

    /**
     * 显示空状态
     */
    showEmptyState() {
        this.currentPois = [];
        this.renderPoiTable([]);
    },

    /**
     * 获取日期字符串
     */
    getDateStr() {
        const d = new Date();
        return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
    }
};
