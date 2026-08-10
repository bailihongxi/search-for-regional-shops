/**
 * 百度地图封装
 * 
 * 功能：
 * - 动态加载百度地图API
 * - 地图初始化与定位
 * - 矩形画框（可拖动、可调整大小）
 * - POI搜索提取
 * - 标记点管理
 */

const BaiduMap = {
    map: null,
    ak: '',
    loaded: false,
    rectangle: null, // 选框
    markers: [], // 标记点数组
    isDrawing: false, // 是否正在画框
    drawStartPoint: null,
    onBoundsChange: null, // 选框变化回调

    // 默认中心点：陕西省西安市
    defaultCenter: {
        lng: 108.9398,
        lat: 34.3416
    },
    defaultZoom: 12,

    /**
     * 初始化地图
     * @param {string} containerId - 容器ID
     * @param {string} ak - 百度地图AK
     */
    async init(containerId, ak) {
        if (!ak) {
            throw new Error('请先配置百度地图AK');
        }

        this.ak = ak;

        if (!this.loaded) {
            await this.loadScript();
            this.loaded = true;
        }

        // 创建地图实例
        this.map = new BMap.Map(containerId);
        const point = new BMap.Point(this.defaultCenter.lng, this.defaultCenter.lat);
        this.map.centerAndZoom(point, this.defaultZoom);
        this.map.enableScrollWheelZoom(true);

        console.log('[BaiduMap] 地图初始化完成');
        return this.map;
    },

    /**
     * 动态加载百度地图API脚本
     */
    loadScript() {
        return new Promise((resolve, reject) => {
            if (window.BMap) {
                resolve();
                return;
            }

            const script = document.createElement('script');
            script.src = `https://api.map.baidu.com/api?v=3.0&ak=${this.ak}&callback=baiduMapInitCallback`;
            
            window.baiduMapInitCallback = function() {
                resolve();
            };

            script.onerror = () => {
                reject(new Error('百度地图加载失败，请检查AK是否正确'));
            };

            document.head.appendChild(script);

            // 超时处理
            setTimeout(() => {
                if (!window.BMap) {
                    reject(new Error('百度地图加载超时'));
                }
            }, 15000);
        });
    },

    /**
     * 启用画框模式
     */
    enableDrawing() {
        if (!this.map) return;

        this.isDrawing = true;
        this.map.setDefaultCursor('crosshair');
        
        // 清除已有选框
        this.clearRectangle();

        const self = this;

        this.map.addEventListener('mousedown', function(e) {
            if (!self.isDrawing) return;
            self.drawStartPoint = e.point;
            
            // 创建矩形
            self.rectangle = new BMap.Rectangle(
                new BMap.Bounds(e.point, e.point),
                {
                    strokeColor: '#0071e3',
                    strokeWeight: 2,
                    strokeOpacity: 0.8,
                    fillColor: '#0071e3',
                    fillOpacity: 0.15,
                    enableEditing: true
                }
            );
            self.map.addOverlay(self.rectangle);
        });

        this.map.addEventListener('mousemove', function(e) {
            if (!self.isDrawing || !self.drawStartPoint || !self.rectangle) return;
            
            const bounds = new BMap.Bounds(
                new BMap.Point(
                    Math.min(self.drawStartPoint.lng, e.point.lng),
                    Math.min(self.drawStartPoint.lat, e.point.lat)
                ),
                new BMap.Point(
                    Math.max(self.drawStartPoint.lng, e.point.lng),
                    Math.max(self.drawStartPoint.lat, e.point.lat)
                )
            );
            self.rectangle.setBounds(bounds);
        });

        this.map.addEventListener('mouseup', function(e) {
            if (!self.isDrawing) return;
            self.isDrawing = false;
            self.map.setDefaultCursor('default');
            
            if (self.rectangle) {
                const bounds = self.rectangle.getBounds();
                if (self.onBoundsChange) {
                    self.onBoundsChange(bounds);
                }
                
                // 启用编辑（拖动、调整大小）
                self.rectangle.enableEditing();
                
                // 监听编辑事件
                self.rectangle.addEventListener('lineupdate', function() {
                    if (self.onBoundsChange) {
                        self.onBoundsChange(self.rectangle.getBounds());
                    }
                });
            }
        });
    },

    /**
     * 禁用画框模式
     */
    disableDrawing() {
        this.isDrawing = false;
        if (this.map) {
            this.map.setDefaultCursor('default');
        }
    },

    /**
     * 获取当前选框的边界
     */
    getBounds() {
        if (!this.rectangle) return null;
        return this.rectangle.getBounds();
    },

    /**
     * 清除选框
     */
    clearRectangle() {
        if (this.rectangle && this.map) {
            this.map.removeOverlay(this.rectangle);
            this.rectangle = null;
        }
        this.drawStartPoint = null;
    },

    /**
     * 清除所有标记点
     */
    clearMarkers() {
        if (this.map && this.markers.length > 0) {
            this.markers.forEach(marker => {
                this.map.removeOverlay(marker);
            });
            this.markers = [];
        }
    },

    /**
     * 清除所有（选框 + 标记点）
     */
    clearAll() {
        this.clearRectangle();
        this.clearMarkers();
        this.disableDrawing();
    },

    /**
     * 在地图上添加标记点
     * @param {Array} pois - POI数组
     */
    addMarkers(pois) {
        if (!this.map) return;

        this.clearMarkers();

        pois.forEach(poi => {
            const point = new BMap.Point(poi.lng, poi.lat);
            const marker = new BMap.Marker(point);
            
            // 添加点击事件
            marker.addEventListener('click', () => {
                const infoWindow = new BMap.InfoWindow(
                    `<div style="padding: 8px;">
                        <div style="font-weight: 600; margin-bottom: 4px;">${poi.name}</div>
                        <div style="font-size: 12px; color: #666;">${poi.address || ''}</div>
                        <div style="font-size: 12px; color: #999; margin-top: 4px;">${poi.category || ''}</div>
                    </div>`
                );
                this.map.openInfoWindow(infoWindow, point);
            });

            this.map.addOverlay(marker);
            this.markers.push(marker);
        });

        console.log(`[BaiduMap] 添加了 ${pois.length} 个标记点`);
    },

    /**
     * 搜索指定区域内的POI
     * @param {object} bounds - 边界 {sw, ne}
     * @param {string} keyword - 关键词/类别
     * @param {Function} onProgress - 进度回调 (pageIndex, totalCount, currentCount)
     * @returns {Promise<Array>} POI数组
     */
    searchPOI(bounds, keyword, onProgress) {
        return new Promise((resolve, reject) => {
            if (!this.map) {
                reject(new Error('地图未初始化'));
                return;
            }

            const allPois = [];
            const self = this;
            let pageIndex = 0;
            const pageSize = 20;

            // 创建本地搜索实例
            const localSearch = new BMap.LocalSearch(this.map, {
                onSearchComplete: function(results) {
                    if (localSearch.getStatus() !== BMAP_STATUS_SUCCESS) {
                        reject(new Error('搜索失败，状态码: ' + localSearch.getStatus()));
                        return;
                    }

                    const total = results.getCurrentNumPois();
                    
                    // 获取当前页的POI
                    for (let i = 0; i < total; i++) {
                        const poi = results.getPoi(i);
                        if (poi) {
                            // 检查是否在选框范围内
                            if (self.isPointInBounds(poi.point, bounds)) {
                                allPois.push({
                                    uid: poi.uid,
                                    name: poi.title,
                                    address: poi.address,
                                    category: poi.type,
                                    lat: poi.point.lat,
                                    lng: poi.point.lng,
                                    phone: poi.phoneNumber || '',
                                    raw: poi
                                });
                            }
                        }
                    }

                    // 进度回调
                    if (onProgress) {
                        onProgress(pageIndex, results.getNumPois(), allPois.length);
                    }

                    // 检查是否还有下一页
                    if (pageIndex < results.getNumPages() - 1 && allPois.length < 400) {
                        pageIndex++;
                        setTimeout(() => {
                            localSearch.gotoPage(pageIndex);
                        }, 200); // 加延迟避免请求过快
                    } else {
                        // 去重
                        const uniquePois = self.deduplicatePois(allPois);
                        resolve(uniquePois);
                    }
                }
            });

            // 设置搜索范围
            const searchBounds = new BMap.Bounds(
                new BMap.Point(bounds.sw.lng, bounds.sw.lat),
                new BMap.Point(bounds.ne.lng, bounds.ne.lat)
            );

            localSearch.searchInBounds(keyword === 'all' ? '' : keyword, searchBounds, {
                pageCapacity: pageSize
            });
        });
    },

    /**
     * 判断点是否在边界内
     */
    isPointInBounds(point, bounds) {
        return point.lng >= bounds.sw.lng && 
               point.lng <= bounds.ne.lng &&
               point.lat >= bounds.sw.lat && 
               point.lat <= bounds.ne.lat;
    },

    /**
     * POI去重
     */
    deduplicatePois(pois) {
        const seen = new Set();
        return pois.filter(poi => {
            if (seen.has(poi.uid)) return false;
            seen.add(poi.uid);
            return true;
        });
    },

    /**
     * 格式化边界显示文本
     */
    formatBounds(bounds) {
        if (!bounds) return '未选择';
        const sw = bounds.getSouthWest ? bounds.getSouthWest() : bounds.sw;
        const ne = bounds.getNorthEast ? bounds.getNorthEast() : bounds.ne;
        return `西:${sw.lng.toFixed(4)} 南:${sw.lat.toFixed(4)}  东:${ne.lng.toFixed(4)} 北:${ne.lat.toFixed(4)}`;
    },

    /**
     * 定位到指定坐标
     */
    centerTo(lng, lat, zoom = 15) {
        if (!this.map) return;
        const point = new BMap.Point(lng, lat);
        this.map.centerAndZoom(point, zoom);
    },

    /**
     * 搜索地点并定位
     * @param {string} keyword - 搜索关键词
     * @returns {Promise<object>} 搜索结果 { name, lng, lat, address }
     */
    searchLocation(keyword) {
        return new Promise((resolve, reject) => {
            if (!this.map) {
                reject(new Error('地图未初始化'));
                return;
            }

            const localSearch = new BMap.LocalSearch(this.map, {
                onSearchComplete: function(results) {
                    if (localSearch.getStatus() !== BMAP_STATUS_SUCCESS) {
                        reject(new Error('搜索失败'));
                        return;
                    }

                    const pois = results.getCurrentNumPois();
                    if (pois === 0) {
                        reject(new Error('未找到相关地点'));
                        return;
                    }

                    // 获取第一个结果
                    const poi = results.getPoi(0);
                    const result = {
                        uid: poi.uid,
                        name: poi.title,
                        address: poi.address,
                        lng: poi.point.lng,
                        lat: poi.point.lat,
                        city: poi.city || ''
                    };

                    // 定位到该地点
                    const point = new BMap.Point(result.lng, result.lat);
                    this.map.centerAndZoom(point, 16);

                    // 添加标记
                    if (this._searchMarker) {
                        this.map.removeOverlay(this._searchMarker);
                    }
                    const marker = new BMap.Marker(point);
                    this.map.addOverlay(marker);
                    this._searchMarker = marker;

                    // 显示信息窗口
                    const infoWindow = new BMap.InfoWindow(
                        `<div style="padding: 8px;">
                            <div style="font-weight: 600; margin-bottom: 4px;">${result.name}</div>
                            <div style="font-size: 12px; color: #666;">${result.address || ''}</div>
                        </div>`
                    );
                    marker.addEventListener('click', () => {
                        this.map.openInfoWindow(infoWindow, point);
                    });
                    this.map.openInfoWindow(infoWindow, point);

                    resolve(result);
                }.bind(this)
            });

            localSearch.search(keyword);
        });
    },

    /**
     * 清除搜索标记
     */
    clearSearchMarker() {
        if (this._searchMarker && this.map) {
            this.map.removeOverlay(this._searchMarker);
            this._searchMarker = null;
        }
    }
};
