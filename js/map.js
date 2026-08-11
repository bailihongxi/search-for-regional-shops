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
    drawingManager: null, // 绘图管理器
    drawingManagerLoaded: false, // 绘图库是否已加载
    rectangle: null, // 选框
    markers: [], // 标记点数组
    redMarkers: [], // 红点标记数组
    isDrawing: false, // 是否处于画框模式
    onBoundsChange: null, // 选框变化回调
    _areaLabel: null, // 区域大小标签
    _searchMarker: null, // 搜索结果标记点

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

        // 添加缩放控件
        this.map.addControl(new BMap.NavigationControl({
            anchor: BMAP_ANCHOR_TOP_LEFT,
            type: BMAP_NAVIGATION_CONTROL_LARGE
        }));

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
     * 加载绘图管理器库（DrawingManager）
     */
    loadDrawingManager() {
        return new Promise((resolve, reject) => {
            if (this.drawingManagerLoaded && window.BMapLib) {
                resolve();
                return;
            }

            // 加载CSS
            const css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = 'https://api.map.baidu.com/library/DrawingManager/1.4/src/DrawingManager_min.css';
            document.head.appendChild(css);

            // 加载JS
            const js = document.createElement('script');
            js.src = 'https://api.map.baidu.com/library/DrawingManager/1.4/src/DrawingManager_min.js';
            js.onload = () => {
                this.drawingManagerLoaded = true;
                console.log('[BaiduMap] DrawingManager库加载完成');
                resolve();
            };
            js.onerror = () => {
                reject(new Error('DrawingManager库加载失败'));
            };
            document.body.appendChild(js);
        });
    },

    /**
     * 初始化绘图管理器
     */
    async initDrawingManager() {
        if (this.drawingManager) return;

        await this.loadDrawingManager();

        const self = this;

        this.drawingManager = new BMapLib.DrawingManager(this.map, {
            isOpen: false,
            enableDrawingTool: false,
            rectangleOptions: {
                strokeColor: '#0071e3',
                strokeWeight: 3,
                strokeOpacity: 1,
                fillColor: '#0071e3',
                fillOpacity: 0.25
            }
        });

        // 监听矩形绘制完成事件
        this.drawingManager.addEventListener('rectanglecomplete', function(rect) {
            // 关闭绘图模式
            self.drawingManager.close();
            self.isDrawing = false;

            // 保存矩形
            self.rectangle = rect;

            // 获取边界
            const bounds = rect.getBounds();
            console.log('[BaiduMap] 画框完成:', bounds);

            // 显示区域大小标签
            self._updateAreaLabel(bounds);

            // 触发回调
            if (self.onBoundsChange) {
                self.onBoundsChange(bounds);
            }
        });

        console.log('[BaiduMap] 绘图管理器初始化完成');
    },

    /**
     * 启用画框模式（使用官方DrawingManager）
     */
    async enableDrawing() {
        if (!this.map) return;

        // 确保绘图管理器已初始化
        if (!this.drawingManager) {
            await this.initDrawingManager();
        }

        // 清除已有选框
        this.clearRectangle();

        // 设置绘制模式为矩形
        this.drawingManager.setDrawingMode(BMAP_DRAWING_RECTANGLE);
        this.drawingManager.open();
        this.isDrawing = true;

        console.log('[BaiduMap] 已启用画框模式');
    },

    /**
     * 禁用画框模式
     */
    disableDrawing() {
        if (this.drawingManager) {
            this.drawingManager.close();
        }
        this.isDrawing = false;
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
     * 多关键词并行搜索区域内所有POI（增强版，覆盖更多商户类型）
     * @param {object} bounds - 边界范围 {sw: {lng, lat}, ne: {lng, lat}}
     * @param {Function} onProgress - 进度回调 (completedCount, totalKeywords, currentPoiCount)
     * @returns {Promise<Array>} POI数组
     */
    searchAllPOI(bounds, onProgress) {
        return new Promise((resolve, reject) => {
            if (!this.map) {
                reject(new Error('地图未初始化'));
                return;
            }

            const self = this;
            
            // 多关键词列表，覆盖各种商户类型，与高德地图保持一致
            const keywords = [
                // 综合购物类
                '购物', '商铺', '店铺', '商场', '超市', '便利店', '综合市场', '批发市场',
                '五金', '机电', '电气', '电力器材', '商贸', '批发', '零售', '百货',
                // 建材家装类
                '建材', '建材市场', '建材店', '五金机电', '五金店', '电器批发',
                '瓷砖批发', '装修装潢', '吊顶材料', '家用电器', '水暖器材',
                '灯具市场', '玻璃', '家具', '家居', '门窗', '门业', '地板', '涂料', '油漆',
                '防水材料', '保温材料', '石材', '板材', '木材', '型材', '美缝',
                '筛网', '胶带', '外墙', '保温', '防火', '密封',
                '装饰材料', '水漆', '环氧地坪', '乳胶漆', '布艺', '地材', '地膜',
                // 五金机电类
                '阀门', '水泵', '泵业', '电机', '空压机', '减速机', '轴承', '密封件', '油封',
                '紧固件', '螺丝', '螺栓', '法兰', '弯头', '三通', '接头', '管件', '管业',
                '工具', '电动工具', '手动工具', '气动工具', '测量工具', '切割工具', '磨料磨具',
                '砂轮', '切割片', '焊接材料', '焊条', '焊机', '钣金', '冲压', '模具', '机床', '车床', '铣床',
                '自动化设备', '机器人', '工业控制', 'PLC', '变频器', '传感器', '仪器仪表',
                '测绘', '仪器', '对讲机', '液压气动', '气缸', '液压泵', '链条', '齿轮', '皮带',
                '皮带轮', '联轴器', '弹簧', '导轨', '输送带', '托辊', '润滑油',
                '止水螺杆', '丝杆', '套筒', '钢筋', '钻机', '起重机械',
                '焊接器材', '电焊机', '焊丝', '喷涂机', '喷涂设备', '索具', '爬架', '葫芦',
                '标准件', '滑块', '风机', '桥架', '水箱', '电磁阀', '低压电器', '配电柜',
                // 电料照明类
                '电线电缆', '线缆', '电缆', '电工电料', '开关插座', '配电箱', '变压器', '发电机',
                '照明', '灯具', 'LED', '光源', '灯泡', '灯管', '广告', '标识', '标牌',
                '灯箱', '发光字', '显示屏', '监控', '安防', '门禁', '报警', '对讲',
                '户外照明', '工程照明', '光电', '亮化', '应急照明', '灯饰', '台灯',
                '电料', '钢丝绳', '钢绞线', '光伏', '铜业',
                // 水暖暖通类
                '地暖', '散热器', '壁挂炉', '热水器', '太阳能', '暖通', '中央空调',
                '空气能', '采暖', '锅炉', '新风系统', '净水器', '通风设备',
                '消防器材', '消防', '安全防护', '劳保', '交通设施', '停车场设备',
                '卫浴配件', '整体卫浴', '厨卫', '厨卫电器', '净水', '净水器配件', '安全帽',
                // 管材管件类
                '管材', '钢管', '塑料管', '橡胶管', '金属软管', '波纹管', '镀锌管',
                '不锈钢管', '铜管', '铝塑管', 'PPR管', 'PVC管', 'PE管',
                '管道', '护栏网',
                // 钢材金属类
                '钢材', '铝材', '不锈钢', '铜材', '铁艺', '铝合金', '塑钢', '金属材料',
                // 化工原料类
                '化工', '化学试剂', '油墨', '颜料', '染料', '塑料', '橡胶', '树脂', '纤维',
                '绳网', '塑料绳网', '彩条布', '遮阳网', '盖土网', '人造草坪', '草坪',
                '胶管', '胶业', '打包带', '钢带', '气泡膜', '珍珠棉', '缠绕膜', '护角',
                '尼龙扎带', '热缩管', '密目网', '防尘网',
                // 纺织服装类
                '服装', '鞋包', '纺织', '面料', '辅料', '家纺', '床上用品', '窗帘', '地毯',
                '皮革', '箱包', '皮具', '鞋帽',
                // 日用百货类
                '美妆', '珠宝', '眼镜', '文具', '书店', '花店', '礼品', '烟酒', '药品',
                '保健品', '母婴', '宠物', '纸品', '包装', '印刷', '清洁用品', '酒店用品',
                '炊事机械', '厨房用品', '餐具', '厨具', '卫浴洁具', '橱柜', '楼梯',
                '增氧机', '洗车机', '管道疏通', '吸尘器', '扫地机', '高压清洗',
                '办公用品', '打印机', '耗材', '兽药', 'POS机', '智能',
                // 园林农业类
                '园林', '灌溉', '微喷带', '滴灌带',
                // 家电制冷类
                '电器', '空调', '制冷', '制冷配件', '电视挂架', '风扇', '音响', '衡器',
                // 餐饮住宿类
                '餐饮', '美食', '酒店', '宾馆', '民宿', '咖啡', '茶馆', '茶业',
                // 生活服务类
                '生活服务', '美容', '美发', '健身', '娱乐', 'KTV', '电影院',
                '洗浴', '按摩', '洗衣', '维修', '快递', '物流', '照相馆',
                // 金融汽车类
                '银行', '金融', '汽车', '汽修', '加油站', '停车场', '4S店',
                '汽车配件', '轮胎', '电瓶', '机油', '汽车用品', '汽车美容',
                // 教育医疗类
                '教育', '学校', '培训', '幼儿园', '医院', '诊所', '药店',
                // 公司企业类
                '公司', '企业', '工厂', '仓库', '产业园', '写字楼', '商务楼',
                '科技公司', '电气', '机电设备', '工程机械', '建筑机械', '物流设备',
                '仓储设备', '包装设备', '环保设备', '节能设备', '新能源', '电池', '充电桩',
                '财务公司', '财务管理', '贸易公司', '进出口', '批发零售', '经销代理',
                '物资', '经销', '供应', '物资供应', '物资经销', '智造'
            ];

            const allPois = [];
            let completedCount = 0;
            const totalKeywords = keywords.length;
            const searchBounds = new BMap.Bounds(
                new BMap.Point(bounds.sw.lng, bounds.sw.lat),
                new BMap.Point(bounds.ne.lng, bounds.ne.lat)
            );

            // 每个关键词搜索的最大页数
            const maxPagesPerKeyword = 5;

            // 并行搜索所有关键词
            keywords.forEach((keyword, index) => {
                setTimeout(() => {
                    self._searchKeywordInBounds(keyword, searchBounds, bounds, maxPagesPerKeyword, (pois) => {
                        // 合并结果
                        pois.forEach(poi => allPois.push(poi));
                        completedCount++;
                        
                        // 进度回调
                        if (onProgress) {
                            const uniqueCount = self.deduplicatePois(allPois).length;
                            onProgress(completedCount, totalKeywords, uniqueCount);
                        }

                        // 所有关键词搜索完成
                        if (completedCount >= totalKeywords) {
                            // 去重
                            const uniquePois = self.deduplicatePois(allPois);
                            resolve(uniquePois);
                        }
                    });
                }, index * 50); // 每个关键词间隔50ms，加快搜索速度
            });
        });
    },

    /**
     * 搜索单个关键词在指定区域内的POI（内部方法）
     * @param {string} keyword - 关键词
     * @param {BMap.Bounds} searchBounds - 百度地图边界对象
     * @param {object} bounds - 边界范围对象
     * @param {number} maxPages - 最大搜索页数
     * @param {Function} callback - 完成回调 (pois)
     */
    _searchKeywordInBounds(keyword, searchBounds, bounds, maxPages, callback) {
        const self = this;
        const pois = [];
        let pageIndex = 0;
        const pageSize = 20;

        const localSearch = new BMap.LocalSearch(this.map, {
            onSearchComplete: function(results) {
                if (localSearch.getStatus() !== BMAP_STATUS_SUCCESS) {
                    callback(pois); // 搜索失败，返回已收集的结果
                    return;
                }

                const total = results.getCurrentNumPois();
                
                // 获取当前页的POI
                for (let i = 0; i < total; i++) {
                    const poi = results.getPoi(i);
                    if (poi && self.isPointInBounds(poi.point, bounds)) {
                        pois.push({
                            uid: poi.uid,
                            name: poi.title,
                            address: poi.address,
                            category: poi.type || keyword,
                            lat: poi.point.lat,
                            lng: poi.point.lng,
                            phone: poi.phoneNumber || '',
                            raw: poi
                        });
                    }
                }

                // 检查是否还有下一页
                const totalPages = results.getNumPages();
                if (pageIndex < totalPages - 1 && pageIndex < maxPages - 1) {
                    pageIndex++;
                    setTimeout(() => {
                        localSearch.gotoPage(pageIndex);
                    }, 200);
                } else {
                    callback(pois);
                }
            }
        });

        localSearch.searchInBounds(keyword, searchBounds, {
            pageCapacity: pageSize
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
     * 直接添加已选中（绿色）标记点
     * @param {Array} pois - POI数组
     * @param {Function} onClick - 点击回调
     */
    addSelectedMarkers(pois, onClick) {
        if (!this.map) return;

        // 清除旧的标记
        this.clearRedMarkers();

        const self = this;

        pois.forEach(poi => {
            const point = new BMap.Point(poi.lng, poi.lat);

            // 创建绿色图标（已选中状态）
            const icon = new BMap.Icon(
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

        console.log(`[BaiduMap] 添加了 ${pois.length} 个绿色标记点（已选中）`);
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
