/**
 * 地图提取页
 */

const MapPage = {
    inited: false,
    mapInited: false,
    currentBounds: null,
    lastExtractCount: 0,
    lastRecordId: null,

    /**
     * 页面显示时调用
     */
    async onShow(params) {
        if (!this.inited) {
            this.init();
            this.inited = true;
        }

        // 如果有定位参数，定位到指定位置
        if (params && params.lng && params.lat) {
            if (this.mapInited) {
                BaiduMap.centerTo(params.lng, params.lat, 16);
            }
        }

        // 检查AK配置
        const ak = await DB.getConfig('baidu_ak');
        if (!ak) {
            this.showNoAKTip();
            return;
        }

        // 初始化地图
        if (!this.mapInited) {
            try {
                await BaiduMap.init('baidu-map', ak);
                this.mapInited = true;
                this.hideNoAKTip();
                this.bindMapEvents();
                console.log('[MapPage] 地图初始化成功');
            } catch (e) {
                UI.toast('地图加载失败: ' + e.message, 'error');
                console.error('[MapPage] 地图初始化失败:', e);
            }
        }
    },

    /**
     * 初始化页面
     */
    init() {
        console.log('[MapPage] 初始化');
        this.bindEvents();
    },

    /**
     * 绑定页面按钮事件
     */
    bindEvents() {
        // 搜索按钮
        document.getElementById('map-search-btn').addEventListener('click', () => {
            this.searchLocation();
        });

        // 搜索框回车搜索
        document.getElementById('map-search-input').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.searchLocation();
            }
        });

        // 画框按钮
        document.getElementById('map-draw-btn').addEventListener('click', () => {
            this.startDrawing();
        });

        // 提取按钮
        document.getElementById('map-extract-btn').addEventListener('click', () => {
            this.extractPOI();
        });

        // 清除按钮
        document.getElementById('map-clear-btn').addEventListener('click', () => {
            this.clearAll();
        });
    },

    /**
     * 搜索地点
     */
    async searchLocation() {
        if (!this.mapInited) {
            UI.toast('地图未加载', 'warning');
            return;
        }

        const keyword = document.getElementById('map-search-input').value.trim();
        if (!keyword) {
            UI.toast('请输入搜索关键词', 'warning');
            return;
        }

        UI.toast('正在搜索...', 'info');

        try {
            const result = await BaiduMap.searchLocation(keyword);
            UI.toast(`已定位到：${result.name}`, 'success');
        } catch (e) {
            UI.toast('搜索失败：' + e.message, 'error');
            console.error('[MapPage] 地点搜索失败:', e);
        }
    },

    /**
     * 绑定地图事件
     */
    bindMapEvents() {
        BaiduMap.onBoundsChange = (bounds) => {
            this.currentBounds = bounds;
            this.updateStatusBounds(bounds);
        };
    },

    /**
     * 开始画框
     */
    startDrawing() {
        if (!this.mapInited) {
            UI.toast('地图未加载', 'warning');
            return;
        }
        BaiduMap.enableDrawing();
        UI.toast('在地图上拖动鼠标画框', 'info');
    },

    /**
     * 提取POI
     */
    async extractPOI() {
        if (!this.mapInited) {
            UI.toast('地图未加载', 'warning');
            return;
        }

        const bounds = BaiduMap.getBounds();
        if (!bounds) {
            UI.toast('请先在地图上画框选择区域', 'warning');
            return;
        }

        const category = document.getElementById('map-category').value;
        const categoryText = document.getElementById('map-category').options[document.getElementById('map-category').selectedIndex].text;

        const sw = bounds.getSouthWest();
        const ne = bounds.getNorthEast();
        const boundsObj = {
            sw: { lng: sw.lng, lat: sw.lat },
            ne: { lng: ne.lng, lat: ne.lat }
        };

        UI.toast('正在提取POI数据...', 'info');

        try {
            const pois = await BaiduMap.searchPOI(boundsObj, category, (page, total, current) => {
                this.updateStatusCount(current);
            });

            // 在地图上显示标记点
            BaiduMap.addMarkers(pois);
            this.lastExtractCount = pois.length;
            this.updateStatusCount(pois.length);

            // 保存到数据库
            if (pois.length > 0) {
                const areaName = this.generateAreaName(boundsObj);
                const recordId = await DB.addRecord({
                    areaName: areaName,
                    bounds: boundsObj,
                    category: categoryText,
                    poiCount: pois.length
                });

                await DB.addPois(pois, recordId);
                this.lastRecordId = recordId;

                // 显示结果弹窗
                this.showResultModal(pois.length, areaName, categoryText);
            } else {
                UI.toast('该区域内未找到POI', 'warning');
            }

        } catch (e) {
            UI.toast('提取失败: ' + e.message, 'error');
            console.error('[MapPage] 提取POI失败:', e);
        }
    },

    /**
     * 生成区域名称
     */
    generateAreaName(bounds) {
        const centerLng = (bounds.sw.lng + bounds.ne.lng) / 2;
        const centerLat = (bounds.sw.lat + bounds.ne.lat) / 2;
        
        // 简单判断大致区域（基于西安的坐标）
        // 实际项目中可以用逆地理编码，这里简化处理
        const lng = centerLng.toFixed(2);
        const lat = centerLat.toFixed(2);
        
        return `区域(${lng}, ${lat})`;
    },

    /**
     * 显示结果弹窗
     */
    showResultModal(count, areaName, category) {
        UI.modal(
            '提取完成',
            `<div style="text-align: center; padding: 10px 0;">
                <div style="font-size: 48px; margin-bottom: 12px;">🎉</div>
                <div style="font-size: 24px; font-weight: 600; color: #1d1d1f; margin-bottom: 8px;">${count} 条</div>
                <div style="font-size: 14px; color: #86868b; margin-bottom: 4px;">区域：${areaName}</div>
                <div style="font-size: 14px; color: #86868b;">类别：${category}</div>
            </div>`,
            [
                {
                    text: '继续提取',
                    type: 'secondary',
                    onClick: () => {
                        UI.closeModal();
                    }
                },
                {
                    text: '去数据页查看',
                    type: 'primary',
                    onClick: () => {
                        UI.closeModal();
                        App.switchPage('data', { recordId: this.lastRecordId });
                    }
                }
            ]
        );
    },

    /**
     * 清除所有
     */
    clearAll() {
        BaiduMap.clearAll();
        BaiduMap.clearSearchMarker();
        this.currentBounds = null;
        this.updateStatusBounds(null);
        this.updateStatusCount(0);
        UI.toast('已清除', 'success');
    },

    /**
     * 更新状态栏-边界
     */
    updateStatusBounds(bounds) {
        const el = document.getElementById('map-status-bounds');
        if (el) {
            el.textContent = '选框范围：' + BaiduMap.formatBounds(bounds);
        }
    },

    /**
     * 更新状态栏-数量
     */
    updateStatusCount(count) {
        const el = document.getElementById('map-status-count');
        if (el) {
            el.textContent = `已提取：${count} 条`;
        }
    },

    /**
     * 显示未配置AK提示
     */
    showNoAKTip() {
        const tip = document.getElementById('map-no-ak-tip');
        if (tip) {
            tip.style.display = 'block';
        }
    },

    /**
     * 隐藏未配置AK提示
     */
    hideNoAKTip() {
        const tip = document.getElementById('map-no-ak-tip');
        if (tip) {
            tip.style.display = 'none';
        }
    }
};
