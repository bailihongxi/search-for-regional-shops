/**
 * 地图提取页
 */

const MapPage = {
    inited: false,
    mapInited: false,
    currentBounds: null,
    lastExtractCount: 0,
    lastRecordId: null,
    
    // 已选POI列表（点击红点累计）
    selectedPois: [],
    // 当前搜索的地点信息
    currentSearchLocation: null,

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
        
        // 显示数据按钮
        const showDataBtn = document.getElementById('map-show-data-btn');
        if (showDataBtn) {
            showDataBtn.addEventListener('click', () => {
                this.showSelectedPois();
            });
        }
        
        // 清空已选按钮
        const clearSelectedBtn = document.getElementById('map-clear-selected-btn');
        if (clearSelectedBtn) {
            clearSelectedBtn.addEventListener('click', () => {
                this.clearSelectedPois();
            });
        }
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

        UI.toast('正在搜索地点...', 'info');

        try {
            const result = await BaiduMap.searchLocation(keyword);
            this.currentSearchLocation = result;
            UI.toast(`已定位到：${result.name}`, 'success');
            
            // 自动搜索周边1km的POI并显示红点
            setTimeout(() => {
                this.searchNearbyAndShowRedMarkers(result.lng, result.lat);
            }, 500);
        } catch (e) {
            UI.toast('搜索失败：' + e.message, 'error');
            console.error('[MapPage] 地点搜索失败:', e);
        }
    },
    
    /**
     * 搜索周边POI并显示红色标记点
     */
    async searchNearbyAndShowRedMarkers(lng, lat) {
        UI.toast('正在加载周边POI...', 'info');
        
        try {
            const category = document.getElementById('map-category').value;
            const keyword = category === 'all' ? '' : category;
            
            const pois = await BaiduMap.searchNearbyPOI(lng, lat, 1000, keyword, (page, total, current) => {
                this.updateStatusCount(current);
            });
            
            // 添加红色标记点，点击时添加到已选列表
            BaiduMap.addRedMarkers(pois, (poi, marker) => {
                this.onRedMarkerClick(poi, marker);
            });
            
            this.updateStatusCount(pois.length);
            UI.toast(`找到 ${pois.length} 个周边POI，点击红点可选择`, 'success');
            
        } catch (e) {
            UI.toast('周边POI加载失败：' + e.message, 'error');
            console.error('[MapPage] 周边POI搜索失败:', e);
        }
    },
    
    /**
     * 红点点击事件
     */
    onRedMarkerClick(poi, marker) {
        // 检查是否已选择
        const exists = this.selectedPois.find(p => p.uid === poi.uid);
        if (exists) {
            UI.toast('该POI已选择', 'warning');
            return;
        }
        
        // 添加到已选列表
        this.selectedPois.push(poi);
        
        // 设置标记为已选中状态
        BaiduMap.setMarkerSelected(poi.uid);
        
        // 更新状态栏
        this.updateSelectedCount();
        
        UI.toast(`已添加：${poi.name}`, 'success');
    },
    
    /**
     * 更新已选数量显示
     */
    updateSelectedCount() {
        const el = document.getElementById('map-selected-count');
        if (el) {
            el.textContent = `已选：${this.selectedPois.length} 条`;
        }
    },
    
    /**
     * 显示已选POI列表
     */
    showSelectedPois() {
        if (this.selectedPois.length === 0) {
            UI.toast('还没有选择任何POI', 'warning');
            return;
        }
        
        // 生成表格HTML
        let tableHtml = `
            <div style="max-height: 500px; overflow-y: auto;">
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                    <thead>
                        <tr style="background: #f5f5f7; position: sticky; top: 0;">
                            <th style="padding: 10px; text-align: left; border-bottom: 1px solid #e5e5e7;">#</th>
                            <th style="padding: 10px; text-align: left; border-bottom: 1px solid #e5e5e7;">名称</th>
                            <th style="padding: 10px; text-align: left; border-bottom: 1px solid #e5e5e7;">地址</th>
                            <th style="padding: 10px; text-align: left; border-bottom: 1px solid #e5e5e7;">电话</th>
                            <th style="padding: 10px; text-align: left; border-bottom: 1px solid #e5e5e7;">店铺类型</th>
                        </tr>
                    </thead>
                    <tbody>
        `;
        
        this.selectedPois.forEach((poi, index) => {
            tableHtml += `
                <tr style="border-bottom: 1px solid #f0f0f2;">
                    <td style="padding: 8px 10px; color: #86868b;">${index + 1}</td>
                    <td style="padding: 8px 10px; font-weight: 500; color: #1d1d1f;">${poi.name}</td>
                    <td style="padding: 8px 10px; color: #424245;">${poi.address || '-'}</td>
                    <td style="padding: 8px 10px; color: #0071e3;">${poi.phone || '-'}</td>
                    <td style="padding: 8px 10px; color: #86868b;">${poi.category || '-'}</td>
                </tr>
            `;
        });
        
        tableHtml += `
                    </tbody>
                </table>
            </div>
            <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e5e7; display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 13px; color: #86868b;">共 ${this.selectedPois.length} 条POI数据</span>
            </div>
        `;
        
        UI.modal(
            '已选POI列表',
            tableHtml,
            [
                {
                    text: '关闭',
                    type: 'secondary',
                    onClick: () => {
                        UI.closeModal();
                    }
                },
                {
                    text: '导出CSV',
                    type: 'secondary',
                    onClick: () => {
                        this.exportSelectedPois();
                    }
                },
                {
                    text: '保存到数据库',
                    type: 'primary',
                    onClick: () => {
                        this.saveSelectedPois();
                    }
                }
            ]
        );
    },
    
    /**
     * 导出已选POI
     */
    exportSelectedPois() {
        if (this.selectedPois.length === 0) return;
        
        const columns = [
            { key: 'name', label: '名称' },
            { key: 'address', label: '地址' },
            { key: 'phone', label: '电话' },
            { key: 'category', label: '店铺类型' },
            { key: 'lng', label: '经度' },
            { key: 'lat', label: '纬度' }
        ];
        
        const locationName = this.currentSearchLocation ? this.currentSearchLocation.name : '框选区域';
        ExportUtil.exportCSV(this.selectedPois, columns, `已选POI_${locationName}_${Date.now()}.csv`);
        
        UI.toast('导出成功', 'success');
    },
    
    /**
     * 保存已选POI到数据库
     */
    async saveSelectedPois() {
        if (this.selectedPois.length === 0) return;
        
        try {
            const locationName = this.currentSearchLocation ? this.currentSearchLocation.name : '手动选择';
            const areaName = `${locationName}周边(已选${this.selectedPois.length}个)`;
            
            const recordId = await DB.addRecord({
                areaName: areaName,
                bounds: null,
                category: '手动选择',
                poiCount: this.selectedPois.length
            });
            
            await DB.addPois(this.selectedPois, recordId);
            
            UI.toast(`已保存 ${this.selectedPois.length} 条POI数据`, 'success');
            UI.closeModal();
            
        } catch (e) {
            UI.toast('保存失败：' + e.message, 'error');
            console.error('[MapPage] 保存已选POI失败:', e);
        }
    },
    
    /**
     * 清空已选POI
     */
    clearSelectedPois() {
        if (this.selectedPois.length === 0) {
            UI.toast('没有已选的POI', 'warning');
            return;
        }
        
        UI.confirm(
            '确认清空',
            `确定要清空已选的 ${this.selectedPois.length} 条POI吗？`,
            () => {
                this.selectedPois = [];
                this.updateSelectedCount();
                
                // 重新加载红点（恢复未选中状态）
                if (this.currentSearchLocation) {
                    // 搜索地点周边的情况
                    this.searchNearbyAndShowRedMarkers(
                        this.currentSearchLocation.lng,
                        this.currentSearchLocation.lat
                    );
                } else if (this.currentBounds) {
                    // 框选区域的情况
                    this.searchBoundsAndShowRedMarkers(this.currentBounds);
                }
                
                UI.toast('已清空选择', 'success');
            }
        );
    },

    /**
     * 绑定地图事件
     */
    bindMapEvents() {
        BaiduMap.onBoundsChange = (bounds) => {
            this.currentBounds = bounds;
            this.updateStatusBounds(bounds);
            
            // 画框完成，更新按钮状态
            this.updateDrawButtonState(false);
            
            // 框选完成后自动搜索区域内POI并显示红点
            if (bounds) {
                // 延迟一下，等画框动画完成
                setTimeout(() => {
                    this.searchBoundsAndShowRedMarkers(bounds);
                }, 800);
            }
        };
    },
    
    /**
     * 搜索框选区域内的POI并显示红色标记点
     */
    async searchBoundsAndShowRedMarkers(bounds) {
        if (!bounds) return;
        
        UI.toast('正在加载区域内POI...', 'info');
        
        try {
            const sw = bounds.getSouthWest ? bounds.getSouthWest() : bounds.sw;
            const ne = bounds.getNorthEast ? bounds.getNorthEast() : bounds.ne;
            const boundsObj = {
                sw: { lng: sw.lng, lat: sw.lat },
                ne: { lng: ne.lng, lat: ne.lat }
            };
            
            const category = document.getElementById('map-category').value;
            const keyword = category === 'all' ? '' : category;
            
            const pois = await BaiduMap.searchPOI(boundsObj, keyword, (page, total, current) => {
                this.updateStatusCount(current);
            });
            
            // 添加红色标记点，点击时添加到已选列表
            BaiduMap.addRedMarkers(pois, (poi, marker) => {
                this.onRedMarkerClick(poi, marker);
            });
            
            this.updateStatusCount(pois.length);
            this._lastBoundsPois = pois; // 保存用于清空后重新加载
            
            if (pois.length > 0) {
                UI.toast(`找到 ${pois.length} 个POI，点击红点可选择`, 'success');
            } else {
                UI.toast('该区域内未找到POI', 'warning');
            }
            
        } catch (e) {
            UI.toast('POI加载失败：' + e.message, 'error');
            console.error('[MapPage] 区域POI搜索失败:', e);
        }
    },

    /**
     * 开始画框
     */
    startDrawing() {
        if (!this.mapInited) {
            UI.toast('地图未加载', 'warning');
            return;
        }
        
        // 切换画框模式
        if (BaiduMap.isDrawing) {
            // 已经在画框模式，取消
            BaiduMap.disableDrawing();
            this.updateDrawButtonState(false);
            UI.toast('已取消画框模式', 'info');
        } else {
            // 进入画框模式
            BaiduMap.enableDrawing();
            this.updateDrawButtonState(true);
            UI.toast('在地图上拖动鼠标画框，松开完成选择', 'info');
        }
    },
    
    /**
     * 更新画框按钮状态
     */
    updateDrawButtonState(isActive) {
        const btn = document.getElementById('map-draw-btn');
        if (btn) {
            if (isActive) {
                btn.classList.add('btn-primary');
                btn.classList.remove('btn-secondary');
                btn.innerHTML = '✏️ 画框中...';
            } else {
                btn.classList.remove('btn-primary');
                btn.classList.add('btn-secondary');
                btn.innerHTML = '✏️ 画框';
            }
        }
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
        BaiduMap.clearRedMarkers();
        BaiduMap.disableDrawing();
        this.currentBounds = null;
        this.currentSearchLocation = null;
        this.selectedPois = [];
        this.updateDrawButtonState(false);
        this.updateStatusBounds(null);
        this.updateStatusCount(0);
        this.updateSelectedCount();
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
