/**
 * 地图提取页
 */

const MapPage = {
    inited: false,
    mapInited: false,
    amapInited: false,
    currentMapType: 'baidu', // 'baidu' 或 'amap'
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

        // 检查AK配置（支持百度或高德，只要配置一个即可使用）
        const baiduAk = await DB.getConfig('baidu_ak');
        const amapKey = await DB.getConfig('amap_key');
        const amapSecurity = await DB.getConfig('amap_security');
        const hasBaidu = !!baiduAk;
        const hasAmap = !!(amapKey && amapSecurity);

        if (!hasBaidu && !hasAmap) {
            // 两个都没配置，显示提示
            this.showNoAKTip();
            return;
        }

        // 至少配置了一个地图，隐藏提示
        this.hideNoAKTip();

        // 初始化百度地图（如果配置了百度AK）
        if (hasBaidu && !this.mapInited) {
            try {
                await BaiduMap.init('baidu-map', baiduAk);
                this.mapInited = true;
                this.bindMapEvents();
                console.log('[MapPage] 百度地图初始化成功');
            } catch (e) {
                UI.toast('百度地图加载失败: ' + e.message, 'error');
                console.error('[MapPage] 百度地图初始化失败:', e);
            }
        }

        // 如果只配置了高德AK，自动切换到高德地图
        if (!hasBaidu && hasAmap && this.currentMapType === 'baidu') {
            this.switchMap('amap');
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
     * 切换地图类型
     */
    async switchMap(type) {
        if (this.currentMapType === type) return;

        // 清除当前地图的标记和选框
        this.clearAll();

        if (type === 'baidu') {
            // 切换到百度地图
            document.getElementById('baidu-map').style.display = 'block';
            document.getElementById('amap').style.display = 'none';
            document.getElementById('map-switch-baidu').style.background = '#0071e3';
            document.getElementById('map-switch-baidu').style.color = 'white';
            document.getElementById('map-switch-amap').style.background = 'transparent';
            document.getElementById('map-switch-amap').style.color = '#86868b';
            this.currentMapType = 'baidu';
            // 更新画框按钮可用性
            this.updateDrawButtonAvailability();
            UI.toast('已切换到百度地图', 'info');
        } else if (type === 'amap') {
            // 检查高德配置
            const key = await DB.getConfig('amap_key');
            const security = await DB.getConfig('amap_security');
            if (!key || !security) {
                UI.toast('请先在设置页配置高德地图Key和安全密钥', 'warning');
                return;
            }

            // 初始化高德地图（如果还没初始化）
            if (!this.amapInited) {
                try {
                    await AMapWrapper.init('amap', key, security);
                    this.amapInited = true;
                    this.bindAMapEvents();
                    console.log('[MapPage] 高德地图初始化成功');
                } catch (e) {
                    UI.toast('高德地图加载失败: ' + e.message, 'error');
                    return;
                }
            }

            // 切换到高德地图
            document.getElementById('baidu-map').style.display = 'none';
            document.getElementById('amap').style.display = 'block';
            document.getElementById('map-switch-amap').style.background = '#0071e3';
            document.getElementById('map-switch-amap').style.color = 'white';
            document.getElementById('map-switch-baidu').style.background = 'transparent';
            document.getElementById('map-switch-baidu').style.color = '#86868b';
            this.currentMapType = 'amap';
            // 重新计算地图大小（容器从隐藏变为显示后需要resize）
            setTimeout(() => {
                AMapWrapper.resize();
            }, 100);
            // 更新画框按钮可用性
            this.updateDrawButtonAvailability();
            UI.toast('已切换到高德地图', 'info');
        }
    },

    /**
     * 绑定高德地图事件
     */
    bindAMapEvents() {
        AMapWrapper.onBoundsChange = (bounds) => {
            this.currentBounds = bounds;
            this.updateStatusBounds(bounds);
        };

        AMapWrapper.onDrawComplete = (bounds) => {
            // 画框完成后自动搜索POI并全部选中
            this.searchBoundsAndSelectAllAMap(bounds);
        };

        // 监听高德地图缩放级别变化
        if (AMapWrapper.map) {
            AMapWrapper.map.on('zoomend', () => {
                this.updateDrawButtonAvailability();
            });

            // 初始化时检查一次
            this.updateDrawButtonAvailability();
        }
    },

    /**
     * 绑定页面按钮事件
     */
    bindEvents() {
        // 切换到百度地图
        document.getElementById('map-switch-baidu').addEventListener('click', () => {
            this.switchMap('baidu');
        });

        // 切换到高德地图
        document.getElementById('map-switch-amap').addEventListener('click', () => {
            this.switchMap('amap');
        });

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
        const mapInited = this.currentMapType === 'baidu' ? this.mapInited : this.amapInited;
        if (!mapInited) {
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
            const mapApi = this.currentMapType === 'baidu' ? BaiduMap : AMapWrapper;
            const result = await mapApi.searchLocation(keyword);
            this.currentSearchLocation = result;
            UI.toast(`已定位到：${result.name}`, 'success');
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
     * 红点点击事件 - 弹出详细信息对话框
     */
    onRedMarkerClick(poi, marker) {
        // 检查是否已选择
        const exists = this.selectedPois.find(p => p.uid === poi.uid);
        if (exists) {
            UI.toast('该商户已添加到数据列表', 'warning');
            return;
        }

        // 弹出商户详细信息对话框
        this.showPoiDetailModal(poi);
    },

    /**
     * 显示商户详细信息对话框
     */
    showPoiDetailModal(poi) {
        const self = this;
        
        // 构建对话框内容
        const content = `
            <div style="padding: 10px 0;">
                <div style="margin-bottom: 20px;">
                    <div style="font-size: 18px; font-weight: 600; color: #1d1d1f; margin-bottom: 8px;">
                        ${poi.name || '未知商户'}
                    </div>
                </div>
                
                <div style="display: flex; flex-direction: column; gap: 12px;">
                    <div style="display: flex; align-items: flex-start;">
                        <div style="width: 70px; color: #86868b; font-size: 14px; flex-shrink: 0;">📍 地址</div>
                        <div style="flex: 1; color: #1d1d1f; font-size: 14px; line-height: 1.5;">
                            ${poi.address || '暂无地址信息'}
                        </div>
                    </div>
                    
                    <div style="display: flex; align-items: center;">
                        <div style="width: 70px; color: #86868b; font-size: 14px; flex-shrink: 0;">📞 电话</div>
                        <div style="flex: 1; color: #1d1d1f; font-size: 14px;">
                            ${poi.phone || '暂无电话信息'}
                        </div>
                    </div>
                    
                    <div style="display: flex; align-items: center;">
                        <div style="width: 70px; color: #86868b; font-size: 14px; flex-shrink: 0;">🏷️ 标签</div>
                        <div style="flex: 1;">
                            ${poi.category ? `
                                <span style="display: inline-block; padding: 4px 10px; background: #e8f0fe; color: #0071e3; border-radius: 12px; font-size: 12px; font-weight: 500;">
                                    ${poi.category}
                                </span>
                            ` : '<span style="color: #86868b; font-size: 14px;">暂无标签</span>'}
                        </div>
                    </div>
                    
                    <div style="display: flex; align-items: center;">
                        <div style="width: 70px; color: #86868b; font-size: 14px; flex-shrink: 0;">🌍 坐标</div>
                        <div style="flex: 1; color: #86868b; font-size: 13px; font-family: monospace;">
                            ${poi.lng?.toFixed(6) || '?'}, ${poi.lat?.toFixed(6) || '?'}
                        </div>
                    </div>
                </div>
                
                <div style="margin-top: 20px; padding-top: 15px; border-top: 1px solid #e5e5e5; color: #86868b; font-size: 13px;">
                    点击「添加到数据」按钮，将此商户信息保存到数据管理页面
                </div>
            </div>
        `;

        UI.modal('🏪 商户详细信息', content, [
            {
                text: '取消',
                type: 'secondary',
                onClick: () => {
                    UI.closeModal();
                }
            },
            {
                text: '➕ 添加到数据',
                type: 'primary',
                onClick: () => {
                    self.addPoiToSelected(poi);
                    UI.closeModal();
                }
            }
        ]);
    },

    /**
     * 添加POI到已选列表
     */
    addPoiToSelected(poi) {
        // 检查是否已选择
        const exists = this.selectedPois.find(p => p.uid === poi.uid);
        if (exists) {
            UI.toast('该商户已在列表中', 'warning');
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
            UI.toast('暂无数据，请先画框选择区域', 'warning');
            return;
        }
        
        // 统计各类别数量
        const categoryStats = {};
        this.selectedPois.forEach(poi => {
            const cat = poi.category || '未分类';
            categoryStats[cat] = (categoryStats[cat] || 0) + 1;
        });
        
        let statsHtml = '';
        const topCategories = Object.entries(categoryStats)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);
        
        topCategories.forEach(([cat, count]) => {
            statsHtml += `<span style="background: #f0f0f2; padding: 4px 10px; border-radius: 12px; font-size: 12px; margin-right: 8px; margin-bottom: 4px; display: inline-block;">${cat}: ${count}</span>`;
        });
        
        // 生成表格HTML
        const mapTypeText = this.currentMapType === 'baidu' ? '百度地图' : '高德地图';
        let tableHtml = `
            <div style="margin-bottom: 16px; padding: 12px; background: #f5f5f7; border-radius: 8px;">
                <div style="font-size: 14px; font-weight: 600; color: #1d1d1f; margin-bottom: 8px;">📊 数据汇总（${mapTypeText}）</div>
                <div style="font-size: 13px; color: #424245; margin-bottom: 8px;">共找到 <strong style="color: #0071e3;">${this.selectedPois.length}</strong> 家店铺，覆盖 <strong style="color: #0071e3;">${Object.keys(categoryStats).length}</strong> 种类型</div>
                <div>${statsHtml}</div>
            </div>
            <div style="max-height: 400px; overflow-y: auto; border: 1px solid #e5e5e7; border-radius: 8px;">
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                    <thead>
                        <tr style="background: #f5f5f7; position: sticky; top: 0; z-index: 1;">
                            <th style="padding: 10px 12px; text-align: left; border-bottom: 1px solid #e5e5e7; width: 40px;">#</th>
                            <th style="padding: 10px 12px; text-align: left; border-bottom: 1px solid #e5e5e7;">店铺名称</th>
                            <th style="padding: 10px 12px; text-align: left; border-bottom: 1px solid #e5e5e7;">地址</th>
                            <th style="padding: 10px 12px; text-align: left; border-bottom: 1px solid #e5e5e7; width: 110px;">联系电话</th>
                            <th style="padding: 10px 12px; text-align: left; border-bottom: 1px solid #e5e5e7; width: 100px;">店铺类型</th>
                        </tr>
                    </thead>
                    <tbody>
        `;
        
        this.selectedPois.forEach((poi, index) => {
            tableHtml += `
                <tr style="border-bottom: 1px solid #f0f0f2;">
                    <td style="padding: 10px 12px; color: #86868b;">${index + 1}</td>
                    <td style="padding: 10px 12px; font-weight: 500; color: #1d1d1f;">${poi.name}</td>
                    <td style="padding: 10px 12px; color: #424245; font-size: 12px;">${poi.address || '-'}</td>
                    <td style="padding: 10px 12px; color: #0071e3; font-size: 12px;">${poi.phone || '-'}</td>
                    <td style="padding: 10px 12px;"><span style="background: #e8f4ff; color: #0071e3; padding: 2px 8px; border-radius: 4px; font-size: 11px;">${poi.category || '-'}</span></td>
                </tr>
            `;
        });
        
        tableHtml += `
                    </tbody>
                </table>
            </div>
            <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e5e7; display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 13px; color: #86868b;">共 ${this.selectedPois.length} 条店铺数据</span>
                <span style="font-size: 12px; color: #86868b;">点击「提交保存」将数据保存到本地数据库</span>
            </div>
        `;
        
        UI.modal(
            '📋 显示数据 - 店铺信息汇总',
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
                    text: '提交保存',
                    type: 'primary',
                    onClick: () => {
                        this.submitAndSave();
                    }
                }
            ]
        );
    },
    
    /**
     * 提交并保存到本地数据库
     */
    async submitAndSave() {
        if (this.selectedPois.length === 0) {
            UI.toast('没有可提交的数据', 'warning');
            return;
        }
        
        try {
            // 生成区域名称（兼容BMap.Bounds对象和普通对象）
            let areaName = '框选区域';
            let boundsData = null;
            
            if (this.currentBounds) {
                // 兼容BMap.Bounds对象
                const sw = this.currentBounds.getSouthWest ? this.currentBounds.getSouthWest() : this.currentBounds.sw;
                const ne = this.currentBounds.getNorthEast ? this.currentBounds.getNorthEast() : this.currentBounds.ne;
                
                if (sw && ne) {
                    const centerLng = (sw.lng + ne.lng) / 2;
                    const centerLat = (sw.lat + ne.lat) / 2;
                    areaName = `区域(${centerLng.toFixed(2)}, ${centerLat.toFixed(2)})`;
                    
                    // 转换为可序列化的普通对象
                    boundsData = {
                        sw: { lng: sw.lng, lat: sw.lat },
                        ne: { lng: ne.lng, lat: ne.lat }
                    };
                }
            }
            
            const recordId = await DB.addRecord({
                areaName: areaName,
                bounds: boundsData,
                category: '全部类型',
                poiCount: this.selectedPois.length
            });
            
            await DB.addPois(this.selectedPois, recordId);
            
            UI.toast(`提交成功！已保存 ${this.selectedPois.length} 家店铺信息到数据管理`, 'success');
            UI.closeModal();
            
        } catch (e) {
            UI.toast('提交失败：' + e.message, 'error');
            console.error('[MapPage] 提交保存失败:', e);
        }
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

                // 清除所有标记点
                if (this.currentMapType === 'baidu') {
                    BaiduMap.clearRedMarkers();
                } else {
                    AMapWrapper.clearMarkers();
                }
                this.updateStatusCount(0);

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
            
            // 框选完成后自动搜索区域内POI并全部选中
            if (bounds) {
                // 延迟一下，等画框动画完成
                setTimeout(() => {
                    this.searchBoundsAndSelectAll(bounds);
                }, 800);
            }
        };
        
        // 监听地图缩放级别变化
        if (BaiduMap.map) {
            BaiduMap.map.addEventListener('zoomend', () => {
                this.updateDrawButtonAvailability();
            });
            
            // 初始化时检查一次
            this.updateDrawButtonAvailability();
        }
    },
    
    /**
     * 根据缩放级别更新画框按钮可用性（支持百度/高德双地图）
     */
    updateDrawButtonAvailability() {
        const btn = document.getElementById('map-draw-btn');
        if (!btn) return;

        let zoom = null;
        let maxZoom = 19;

        if (this.currentMapType === 'baidu' && BaiduMap.map) {
            // 百度地图
            zoom = BaiduMap.map.getZoom();
            maxZoom = BaiduMap.map.getMaxZoom ? BaiduMap.map.getMaxZoom() : 19;
        } else if (this.currentMapType === 'amap' && AMapWrapper.map) {
            // 高德地图
            zoom = AMapWrapper.getZoom();
            maxZoom = 20; // 高德地图默认最大缩放级别为20
        } else {
            // 地图未初始化，默认禁用
            btn.disabled = true;
            btn.style.opacity = '0.5';
            btn.style.cursor = 'not-allowed';
            btn.title = '地图未加载';
            return;
        }

        // 当缩放级别达到最大级别-3以上时，启用画框按钮
        const minDrawZoom = maxZoom - 3;
        const canDraw = zoom >= minDrawZoom;

        btn.disabled = !canDraw;
        btn.style.opacity = canDraw ? '1' : '0.5';
        btn.style.cursor = canDraw ? 'pointer' : 'not-allowed';

        if (!canDraw) {
            btn.title = `请将地图放大到 ${minDrawZoom} 级以上再使用画框工具（当前 ${zoom} 级）`;
        } else {
            btn.title = '';
        }
    },
    
    /**
     * 搜索框选区域内所有POI并全部选中（增强版：多关键词并行搜索）
     */
    async searchBoundsAndSelectAll(bounds) {
        if (!bounds) return;
        
        UI.toast('正在搜索区域内所有商户（多关键词并行搜索）...', 'info');
        
        try {
            // 转换边界格式
            const sw = bounds.getSouthWest ? bounds.getSouthWest() : bounds.sw;
            const ne = bounds.getNorthEast ? bounds.getNorthEast() : bounds.ne;
            const boundsObj = {
                sw: { lng: sw.lng, lat: sw.lat },
                ne: { lng: ne.lng, lat: ne.lat }
            };
            
            // 使用多关键词并行搜索，覆盖更多商户类型
            const pois = await BaiduMap.searchAllPOI(boundsObj, (completed, total, current) => {
                this.updateStatusCount(current);
                // 每完成10个关键词更新一次提示
                if (completed % 10 === 0 || completed === total) {
                    UI.toast(`正在搜索... ${completed}/${total} 类，已找到 ${current} 家商户`, 'info');
                }
            });
            
            // 全部添加到已选列表
            this.selectedPois = [...pois];
            this._lastBoundsPois = [...pois];
            
            // 直接在地图上显示绿色标记点（已选中状态）
            BaiduMap.addSelectedMarkers(pois, (poi, marker) => {
                this.onRedMarkerClick(poi, marker);
            });
            
            this.updateSelectedCount();
            
            if (pois.length > 0) {
                UI.toast(`搜索完成！共找到 ${pois.length} 家商户，全部已选中`, 'success');
            } else {
                UI.toast('该区域内未找到商户', 'warning');
            }
            
        } catch (e) {
            console.error('[MapPage] 搜索框选区域POI失败:', e);
            UI.toast('搜索失败: ' + e.message, 'error');
        }
    },

    /**
     * 高德地图：搜索框选区域并全部选中
     */
    async searchBoundsAndSelectAllAMap(bounds) {
        if (!bounds) return;

        UI.toast('正在搜索区域内所有商户（多关键词并行搜索）...', 'info');

        try {
            const sw = bounds.getSouthWest ? bounds.getSouthWest() : bounds.sw;
            const ne = bounds.getNorthEast ? bounds.getNorthEast() : bounds.ne;
            const boundsObj = {
                sw: { lng: sw.lng, lat: sw.lat },
                ne: { lng: ne.lng, lat: ne.lat }
            };

            const pois = await AMapWrapper.searchAllPOI(boundsObj, (completed, total, current) => {
                this.updateStatusCount(current);
                if (completed % 10 === 0 || completed === total) {
                    UI.toast(`正在搜索... ${completed}/${total} 类，已找到 ${current} 家商户`, 'info');
                }
            });

            this.selectedPois = [...pois];
            this._lastBoundsPois = [...pois];

            AMapWrapper.addSelectedMarkers(pois, (poi, marker) => {
                this.onRedMarkerClick(poi, marker);
            });

            // 添加标记点后重新计算地图大小，防止地图变空白
            setTimeout(() => {
                AMapWrapper.resize();
            }, 100);

            this.updateSelectedCount();

            if (pois.length > 0) {
                UI.toast(`搜索完成！共找到 ${pois.length} 家商户，全部已选中`, 'success');
            } else {
                UI.toast('该区域内未找到商户', 'warning');
            }

        } catch (e) {
            console.error('[MapPage] 高德地图搜索框选区域POI失败:', e);
            UI.toast('搜索失败: ' + e.message, 'error');
        }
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
    async startDrawing() {
        if (this.currentMapType === 'baidu') {
            if (!this.mapInited) {
                UI.toast('地图未加载', 'warning');
                return;
            }
            // 切换画框模式
            if (BaiduMap.isDrawing) {
                BaiduMap.disableDrawing();
                this.updateDrawButtonState(false);
                UI.toast('已取消画框模式', 'info');
            } else {
                this.updateDrawButtonState(true);
                UI.toast('正在加载绘图工具...', 'info');
                try {
                    await BaiduMap.enableDrawing();
                    UI.toast('在地图上拖动鼠标画框，松开完成选择', 'info');
                } catch (err) {
                    console.error('启用画框失败:', err);
                    this.updateDrawButtonState(false);
                    UI.toast('绘图工具加载失败', 'error');
                }
            }
        } else {
            // 高德地图
            if (!this.amapInited) {
                UI.toast('地图未加载', 'warning');
                return;
            }
            if (AMapWrapper.isDrawing) {
                AMapWrapper.disableDrawing();
                this.updateDrawButtonState(false);
                UI.toast('已取消画框模式', 'info');
            } else {
                this.updateDrawButtonState(true);
                AMapWrapper.enableDrawing();
                UI.toast('在地图上拖动鼠标画框，松开完成选择', 'info');
            }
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
        if (this.currentMapType === 'baidu') {
            BaiduMap.clearAll();
            BaiduMap.clearSearchMarker();
            BaiduMap.clearRedMarkers();
            BaiduMap.disableDrawing();
        } else {
            AMapWrapper.clearAll();
            AMapWrapper.disableDrawing();
        }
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
            const mapApi = this.currentMapType === 'baidu' ? BaiduMap : AMapWrapper;
            el.textContent = '选框范围：' + mapApi.formatBounds(bounds);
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
