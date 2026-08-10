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
    mapContainer: null, // 地图容器DOM元素
    ak: '',
    loaded: false,
    rectangle: null, // 选框
    markers: [], // 标记点数组
    isDrawing: false, // 是否处于画框模式
    isDragging: false, // 是否正在拖拽画框
    drawStartPoint: null, // 画框起始点（地图坐标）
    onBoundsChange: null, // 选框变化回调
    _drawEventsBound: false, // 事件是否已绑定
    _containerMousedownHandler: null,
    _containerMousemoveHandler: null,
    _containerMouseupHandler: null,
    _docMouseupHandler: null,
    _areaLabel: null, // 区域大小标签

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

        // 保存地图容器引用
        this.mapContainer = document.getElementById(containerId);
        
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
     * 绑定画框事件（只绑定一次）
     * 使用DOM事件方式，更可靠
     */
    _bindDrawEvents() {
        if (this._drawEventsBound) return;
        if (!this.mapContainer) return;

        const self = this;

        // 鼠标按下 - 开始画框
        this._containerMousedownHandler = function(e) {
            if (!self.isDrawing) return;
            
            // 只响应左键
            if (e.button !== 0) return;
            
            // 阻止默认行为和冒泡
            e.preventDefault();
            e.stopPropagation();
            
            // 获取鼠标在容器中的像素位置
            const rect = self.mapContainer.getBoundingClientRect();
            const pixelX = e.clientX - rect.left;
            const pixelY = e.clientY - rect.top;
            
            // 将像素坐标转换为地图坐标
            const pixelPoint = new BMap.Pixel(pixelX, pixelY);
            const mapPoint = self.map.pixelToPoint(pixelPoint);
            
            if (!mapPoint) {
                console.warn('[BaiduMap] 像素坐标转地图坐标失败');
                return;
            }
            
            self.isDragging = true;
            self.drawStartPoint = mapPoint;
            
            // 清除已有选框
            self.clearRectangle();
            
            // 创建初始矩形（很小的尺寸）
            const offset = 0.0001;
            const startBounds = new BMap.Bounds(
                new BMap.Point(mapPoint.lng - offset, mapPoint.lat - offset),
                new BMap.Point(mapPoint.lng + offset, mapPoint.lat + offset)
            );
            
            self.rectangle = new BMap.Rectangle(startBounds, {
                strokeColor: '#0071e3',
                strokeWeight: 3,
                strokeOpacity: 1,
                strokeStyle: 'solid',
                fillColor: '#0071e3',
                fillOpacity: 0.25,
                enableMassClear: false
            });
            
            self.map.addOverlay(self.rectangle);
            
            console.log('[BaiduMap] 开始画框:', mapPoint);
        };

        // 鼠标移动 - 更新框的大小
        this._containerMousemoveHandler = function(e) {
            if (!self.isDrawing || !self.isDragging || !self.drawStartPoint || !self.rectangle) return;
            
            e.preventDefault();
            
            // 获取鼠标在容器中的像素位置
            const rect = self.mapContainer.getBoundingClientRect();
            const pixelX = e.clientX - rect.left;
            const pixelY = e.clientY - rect.top;
            
            // 将像素坐标转换为地图坐标
            const pixelPoint = new BMap.Pixel(pixelX, pixelY);
            const mapPoint = self.map.pixelToPoint(pixelPoint);
            
            if (!mapPoint) return;
            
            // 计算边界
            const minLng = Math.min(self.drawStartPoint.lng, mapPoint.lng);
            const minLat = Math.min(self.drawStartPoint.lat, mapPoint.lat);
            const maxLng = Math.max(self.drawStartPoint.lng, mapPoint.lng);
            const maxLat = Math.max(self.drawStartPoint.lat, mapPoint.lat);
            
            // 确保有最小尺寸
            const minSize = 0.00005;
            if (maxLng - minLng < minSize || maxLat - minLat < minSize) return;
            
            const bounds = new BMap.Bounds(
                new BMap.Point(minLng, minLat),
                new BMap.Point(maxLng, maxLat)
            );
            
            self.rectangle.setBounds(bounds);
        };

        // 鼠标释放 - 完成画框
        this._containerMouseupHandler = function(e) {
            if (!self.isDrawing || !self.isDragging) return;
            
            e.preventDefault();
            
            self.isDragging = false;
            self.isDrawing = false;
            self.mapContainer.style.cursor = 'default';
            
            if (self.rectangle) {
                const bounds = self.rectangle.getBounds();
                const sw = bounds.getSouthWest();
                const ne = bounds.getNorthEast();
                
                // 检查矩形是否有足够大小
                const size = Math.abs(ne.lng - sw.lng) + Math.abs(ne.lat - sw.lat);
                if (size < 0.0002) {
                    // 太小了，清除
                    console.log('[BaiduMap] 画框太小，已清除');
                    self.clearRectangle();
                    return;
                }
                
                console.log('[BaiduMap] 画框完成:', bounds);
                
                // 高亮闪烁效果
                let flashCount = 0;
                const flashInterval = setInterval(() => {
                    if (flashCount >= 4 || !self.rectangle) {
                        clearInterval(flashInterval);
                        if (self.rectangle) {
                            self.rectangle.setFillOpacity(0.25);
                            self.rectangle.setStrokeOpacity(1);
                        }
                        return;
                    }
                    const opacity = flashCount % 2 === 0 ? 0.45 : 0.25;
                    const strokeOpacity = flashCount % 2 === 0 ? 1 : 0.6;
                    self.rectangle.setFillOpacity(opacity);
                    self.rectangle.setStrokeOpacity(strokeOpacity);
                    flashCount++;
                }, 150);
                
                // 触发回调
                if (self.onBoundsChange) {
                    self.onBoundsChange(bounds);
                }
                
                // 启用编辑（拖动、调整大小）
                try {
                    self.rectangle.enableEditing();
                    
                    // 监听编辑事件
                    self.rectangle.addEventListener('lineupdate', function() {
                        if (self.onBoundsChange && self.rectangle) {
                            self.onBoundsChange(self.rectangle.getBounds());
                        }
                    });
                } catch (err) {
                    console.warn('[BaiduMap] 启用编辑失败:', err);
                }
                
                // 显示区域大小标签
                self._updateAreaLabel(bounds);
            }
            
            self.drawStartPoint = null;
        };

        // 文档级别的 mouseup，防止拖到地图外释放导致状态异常
        this._docMouseupHandler = function(e) {
            if (self.isDrawing && self.isDragging) {
                self._containerMouseupHandler(e);
            }
        };

        // 绑定DOM事件
        this.mapContainer.addEventListener('mousedown', this._containerMousedownHandler);
        this.mapContainer.addEventListener('mousemove', this._containerMousemoveHandler);
        this.mapContainer.addEventListener('mouseup', this._containerMouseupHandler);
        document.addEventListener('mouseup', this._docMouseupHandler);

        this._drawEventsBound = true;
        console.log('[BaiduMap] 画框事件绑定完成（DOM事件方式）');
    },

    /**
     * 启用画框模式
     */
    enableDrawing() {
        if (!this.map || !this.mapContainer) return;

        // 确保事件已绑定
        this._bindDrawEvents();

        // 清除已有选框
        this.clearRectangle();

        this.isDrawing = true;
        this.isDragging = false;
        this.mapContainer.style.cursor = 'crosshair';
        
        console.log('[BaiduMap] 已启用画框模式');
    },

    /**
     * 禁用画框模式
     */
    disableDrawing() {
        this.isDrawing = false;
        this.isDragging = false;
        this.drawStartPoint = null;
        if (this.mapContainer) {
            this.mapContainer.style.cursor = 'default';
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
     * 计算区域大小文本
     */
    _calculateAreaText(bounds) {
        if (!bounds || !this.map) return '';
        
        try {
            const sw = bounds.getSouthWest();
            const ne = bounds.getNorthEast();
            
            // 计算宽度和高度（米）
            const topLeft = new BMap.Point(sw.lng, ne.lat);
            const topRight = ne;
            const bottomLeft = sw;
            
            const width = this.map.getDistance(topLeft, topRight);
            const height = this.map.getDistance(topLeft, bottomLeft);
            
            // 计算面积
            const area = width * height;
            
            let widthText, heightText, areaText;
            
            if (width >= 1000) {
                widthText = (width / 1000).toFixed(2) + ' km';
            } else {
                widthText = Math.round(width) + ' m';
            }
            
            if (height >= 1000) {
                heightText = (height / 1000).toFixed(2) + ' km';
            } else {
                heightText = Math.round(height) + ' m';
            }
            
            if (area >= 1000000) {
                areaText = (area / 1000000).toFixed(2) + ' km²';
            } else {
                areaText = Math.round(area) + ' m²';
            }
            
            return `${widthText} × ${heightText}\n${areaText}`;
        } catch (e) {
            return '';
        }
    },

    /**
     * 更新区域大小标签
     */
    _updateAreaLabel(bounds) {
        if (!this.map || !bounds) return;
        
        // 清除旧标签
        if (this._areaLabel) {
            this.map.removeOverlay(this._areaLabel);
            this._areaLabel = null;
        }
        
        const areaText = this._calculateAreaText(bounds);
        if (!areaText) return;
        
        const center = bounds.getCenter();
        const label = new BMap.Label(areaText, {
            position: center,
            offset: new BMap.Size(-50, -10)
        });
        label.setStyle({
            color: '#0071e3',
            fontSize: '12px',
            fontWeight: '600',
            border: '1px solid #0071e3',
            borderRadius: '4px',
            padding: '4px 8px',
            backgroundColor: 'rgba(255,255,255,0.95)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
        });
        this.map.addOverlay(label);
        this._areaLabel = label;
    },

    /**
     * 清除选框
     */
    clearRectangle() {
        if (this.rectangle && this.map) {
            try {
                this.rectangle.disableEditing();
            } catch (e) {
                // 忽略错误
            }
            this.map.removeOverlay(this.rectangle);
            this.rectangle = null;
        }
        
        // 清除区域大小标签
        if (this._areaLabel && this.map) {
            this.map.removeOverlay(this._areaLabel);
            this._areaLabel = null;
        }
        
        this.drawStartPoint = null;
        
        // 通知边界变化
        if (this.onBoundsChange) {
            this.onBoundsChange(null);
        }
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

            // 如果关键词为空或'all'，使用默认搜索词
            const searchKeyword = (keyword === 'all' || !keyword) ? '店铺' : keyword;
            localSearch.searchInBounds(searchKeyword, searchBounds, {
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
    },

    /**
     * 搜索指定中心点周边的POI（圆形范围）
     * @param {number} lng - 中心点经度
     * @param {number} lat - 中心点纬度
     * @param {number} radius - 半径（米），默认1000米
     * @param {string} keyword - 关键词，默认空（全部）
     * @param {Function} onProgress - 进度回调
     * @returns {Promise<Array>} POI数组
     */
    searchNearbyPOI(lng, lat, radius = 1000, keyword = '', onProgress) {
        return new Promise((resolve, reject) => {
            if (!this.map) {
                reject(new Error('地图未初始化'));
                return;
            }

            const allPois = [];
            const self = this;
            let pageIndex = 0;
            const pageSize = 20;

            const centerPoint = new BMap.Point(lng, lat);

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
                        if (poi && poi.point) {
                            // 计算距离，确保在半径范围内
                            const distance = self.map.getDistance(centerPoint, poi.point);
                            if (distance <= radius) {
                                allPois.push({
                                    uid: poi.uid,
                                    name: poi.title,
                                    address: poi.address,
                                    category: poi.type || '',
                                    lat: poi.point.lat,
                                    lng: poi.point.lng,
                                    phone: poi.phoneNumber || '',
                                    distance: Math.round(distance)
                                });
                            }
                        }
                    }

                    // 进度回调
                    if (onProgress) {
                        onProgress(pageIndex, results.getNumPois(), allPois.length);
                    }

                    // 检查是否还有下一页
                    if (pageIndex < results.getNumPages() - 1 && allPois.length < 200) {
                        pageIndex++;
                        setTimeout(() => {
                            localSearch.gotoPage(pageIndex);
                        }, 200);
                    } else {
                        // 去重
                        const uniquePois = self.deduplicatePois(allPois);
                        resolve(uniquePois);
                    }
                }
            });

            // 圆形范围搜索
            // 如果关键词为空，使用默认搜索词
            const searchKeyword = keyword || '店铺';
            localSearch.searchNearby(searchKeyword, centerPoint, radius, {
                pageCapacity: pageSize
            });
        });
    },

    /**
     * 添加红色标记点（可点击选择）
     * @param {Array} pois - POI数组
     * @param {Function} onClick - 点击回调 (poi, marker)
     */
    addRedMarkers(pois, onClick) {
        if (!this.map) return;

        // 清除旧的红点
        this.clearRedMarkers();

        const self = this;

        pois.forEach(poi => {
            const point = new BMap.Point(poi.lng, poi.lat);
            
            // 创建红色图标
            const icon = new BMap.Icon(
                'data:image/svg+xml;base64,' + btoa(`
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="32" viewBox="0 0 24 32">
                        <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill="#ff3b30"/>
                        <circle cx="12" cy="12" r="5" fill="white"/>
                    </svg>
                `),
                new BMap.Size(24, 32),
                {
                    anchor: new BMap.Size(12, 32)
                }
            );

            const marker = new BMap.Marker(point, { icon: icon });
            
            // 添加点击事件
            marker.addEventListener('click', () => {
                if (onClick) {
                    onClick(poi, marker);
                }
            });

            this.map.addOverlay(marker);
            this._redMarkers.push({
                marker: marker,
                poi: poi
            });
        });

        console.log(`[BaiduMap] 添加了 ${pois.length} 个红色标记点`);
    },

    /**
     * 清除所有红色标记点
     */
    clearRedMarkers() {
        if (!this.map) return;
        
        if (this._redMarkers && this._redMarkers.length > 0) {
            this._redMarkers.forEach(item => {
                this.map.removeOverlay(item.marker);
            });
            this._redMarkers = [];
        }
    },

    /**
     * 设置某个红点为已选中状态
     * @param {string} uid - POI的uid
     */
    setMarkerSelected(uid) {
        if (!this._redMarkers) return;
        
        const item = this._redMarkers.find(m => m.poi.uid === uid);
        if (item && item.marker) {
            // 创建已选中的图标（绿色）
            const selectedIcon = new BMap.Icon(
                'data:image/svg+xml;base64,' + btoa(`
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="32" viewBox="0 0 24 32">
                        <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill="#34c759"/>
                        <path d="M6 12l4 4 8-8" stroke="white" stroke-width="2" fill="none"/>
                    </svg>
                `),
                new BMap.Size(24, 32),
                {
                    anchor: new BMap.Size(12, 32)
                }
            );
            item.marker.setIcon(selectedIcon);
        }
    },

    // 红点标记数组
    _redMarkers: [],
    
    // 区域大小标签
    _areaLabel: null
};
