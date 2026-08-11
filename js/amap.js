/**
 * 高德地图 API 封装
 * 提供与百度地图封装类似的接口
 */

const AMapWrapper = {
    map: null,
    ak: null,
    securityCode: null,
    loaded: false,
    loading: false,
    mouseTool: null,
    currentRectangle: null,
    isDrawing: false,
    _markers: [],
    _selectedMarkers: [],
    onBoundsChange: null,
    onDrawComplete: null,

    /**
     * 初始化高德地图
     * @param {string} containerId - 容器ID
     * @param {string} ak - 高德地图Key
     * @param {string} securityCode - 安全密钥
     */
    async init(containerId, ak, securityCode) {
        this.ak = ak;
        this.securityCode = securityCode;

        if (!this.loaded) {
            await this.loadScript();
        }

        if (!this.map) {
            this.map = new AMap.Map(containerId, {
                zoom: 14,
                center: [108.9398, 34.3416], // 西安
                viewMode: '2D',
                mapStyle: 'amap://styles/normal'
            });

            // 添加缩放控件
            AMap.plugin(['AMap.Scale', 'AMap.ToolBar'], () => {
                this.map.addControl(new AMap.Scale());
                this.map.addControl(new AMap.ToolBar({ position: 'RB' }));
            });
        }

        console.log('[AMapWrapper] 高德地图初始化完成');
        return this.map;
    },

    /**
     * 加载高德地图API脚本
     */
    loadScript() {
        return new Promise((resolve, reject) => {
            if (this.loaded) {
                resolve();
                return;
            }

            if (this.loading) {
                // 等待加载完成
                const checkInterval = setInterval(() => {
                    if (this.loaded) {
                        clearInterval(checkInterval);
                        resolve();
                    }
                }, 100);
                return;
            }

            this.loading = true;

            // 设置安全密钥
            window._AMapSecurityConfig = {
                securityJsCode: this.securityCode
            };

            const script = document.createElement('script');
            script.src = `https://webapi.amap.com/maps?v=2.0&key=${this.ak}&plugin=AMap.MouseTool,AMap.PlaceSearch,AMap.Scale,AMap.ToolBar,AMap.Geocoder`;
            script.onload = () => {
                this.loaded = true;
                this.loading = false;
                console.log('[AMapWrapper] 高德地图API加载完成');
                resolve();
            };
            script.onerror = () => {
                this.loading = false;
                reject(new Error('高德地图API加载失败'));
            };
            document.head.appendChild(script);
        });
    },

    /**
     * 初始化画框工具（使用高德官方AMap.MouseTool）
     */
    initMouseTool() {
        if (!this.map) return;
        if (!this.mouseTool) {
            this.mouseTool = new AMap.MouseTool(this.map);
            this.mouseTool.on('draw', (e) => {
                // 画框完成，自动关闭画框模式
                this.isDrawing = false;
                this.mouseTool.close(false);
                this.currentRectangle = e.obj;
                const bounds = this.currentRectangle.getBounds();
                if (this.onBoundsChange) {
                    this.onBoundsChange(bounds);
                }
                if (this.onDrawComplete) {
                    this.onDrawComplete(bounds);
                }
                console.log('[AMapWrapper] 画框完成，边界:', bounds);
            });
        }
    },

    /**
     * 启用画框模式（使用高德官方矩形绘制工具）
     */
    enableDrawing() {
        if (!this.map) return;
        this.initMouseTool();
        this.clearRectangle();
        this.isDrawing = true;
        this.mouseTool.rectangle({
            strokeColor: '#0071e3',
            strokeWeight: 2,
            strokeOpacity: 0.8,
            fillColor: '#0071e3',
            fillOpacity: 0.15,
            strokeStyle: 'solid'
        });
        console.log('[AMapWrapper] 已启用画框模式');
    },

    /**
     * 禁用画框模式
     */
    disableDrawing() {
        this.isDrawing = false;
        if (this.mouseTool) {
            this.mouseTool.close(false);
        }
        console.log('[AMapWrapper] 已禁用画框模式');
    },

    /**
     * 获取当前选框边界
     */
    getBounds() {
        if (this.currentRectangle) {
            return this.currentRectangle.getBounds();
        }
        return null;
    },

    /**
     * 清除选框
     */
    clearRectangle() {
        if (this.currentRectangle) {
            this.map.remove(this.currentRectangle);
            this.currentRectangle = null;
        }
    },

    /**
     * 清除所有标记点
     */
    clearMarkers() {
        if (!this.map) return;
        if (this._markers.length > 0) {
            this.map.remove(this._markers);
            this._markers = [];
        }
        if (this._selectedMarkers.length > 0) {
            this.map.remove(this._selectedMarkers);
            this._selectedMarkers = [];
        }
    },

    /**
     * 重新计算地图大小（容器display切换后调用）
     */
    resize() {
        if (this.map) {
            this.map.resize();
            console.log('[AMapWrapper] 地图resize完成');
        }
    },

    /**
     * 清除所有（选框+标记点）
     */
    clearAll() {
        this.clearRectangle();
        this.clearMarkers();
    },

    /**
     * 直接添加已选中（绿色）标记点
     * @param {Array} pois - POI数组
     * @param {Function} onClick - 点击回调
     */
    addSelectedMarkers(pois, onClick) {
        if (!this.map) return;
        this.clearMarkers();

        const self = this;
        pois.forEach(poi => {
            const marker = new AMap.Marker({
                position: [poi.lng, poi.lat],
                icon: new AMap.Icon({
                    size: new AMap.Size(24, 32),
                    image: 'data:image/svg+xml;base64,' + btoa(`
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="32" viewBox="0 0 24 32">
                            <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill="#34c759"/>
                            <path d="M6 12l4 4 8-8" stroke="white" stroke-width="2" fill="none"/>
                        </svg>
                    `),
                    imageSize: new AMap.Size(24, 32)
                }),
                offset: new AMap.Pixel(-12, -32)
            });

            marker.on('click', () => {
                if (onClick) {
                    onClick(poi, marker);
                }
            });

            this.map.add(marker);
            this._selectedMarkers.push(marker);
        });

        console.log(`[AMapWrapper] 添加了 ${pois.length} 个绿色标记点`);
    },

    /**
     * 多关键词并行搜索POI
     * @param {Object} bounds - 边界 {sw: {lng, lat}, ne: {lng, lat}}
     * @param {Function} onProgress - 进度回调 (completed, total, currentCount)
     */
    searchAllPOI(bounds, onProgress) {
        return new Promise((resolve, reject) => {
            if (!this.map) {
                reject(new Error('地图未初始化'));
                return;
            }

            // 扩展关键词列表，覆盖更多商户类型，特别是建材市场相关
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
            let completed = 0;
            const total = keywords.length;
            const self = this;
            const maxPages = 5; // 每个关键词最多搜索5页，提高覆盖率

            // 转换边界格式
            const searchBounds = new AMap.Bounds(
                [bounds.sw.lng, bounds.sw.lat],
                [bounds.ne.lng, bounds.ne.lat]
            );

            keywords.forEach((keyword, index) => {
                setTimeout(() => {
                    self._searchKeywordInBounds(keyword, searchBounds, bounds, maxPages, (pois) => {
                        pois.forEach(p => {
                            // 检查是否在边界内
                            if (self.isPointInBounds({ lng: p.lng, lat: p.lat }, bounds)) {
                                allPois.push(p);
                            }
                        });
                        completed++;

                        if (onProgress) {
                            onProgress(completed, total, self.deduplicatePois(allPois).length);
                        }

                        if (completed >= total) {
                            const unique = self.deduplicatePois(allPois);
                            resolve(unique);
                        }
                    });
                }, index * 50);
            });
        });
    },

    /**
     * 搜索单个关键词在指定区域内的POI（支持多页搜索）
     * @param {string} keyword - 关键词
     * @param {AMap.Bounds} searchBounds - 高德地图边界对象
     * @param {object} bounds - 边界范围对象
     * @param {number} maxPages - 最大搜索页数
     * @param {Function} callback - 完成回调 (pois)
     */
    _searchKeywordInBounds(keyword, searchBounds, bounds, maxPages, callback) {
        const self = this;
        const allPois = [];
        let currentPage = 1;
        const pageSize = 20;

        function searchPage(page) {
            try {
                const placeSearch = new AMap.PlaceSearch({
                    pageSize: pageSize,
                    pageIndex: page,
                    extensions: 'all'
                });

                placeSearch.searchInBounds(keyword, searchBounds, (status, result) => {
                    if (status === 'complete' && result.poiList && result.poiList.pois) {
                        result.poiList.pois.forEach(item => {
                            // 简化类别：高德type格式为"餐饮服务;中餐厅;中餐厅"，只取第一个分类
                            let category = item.type || '';
                            if (category && category.includes(';')) {
                                category = category.split(';')[0];
                            }
                            allPois.push({
                                uid: item.id || item.poiId,
                                name: item.name,
                                address: item.address || '',
                                phone: item.tel || '',
                                category: category,
                                lat: item.location.lat,
                                lng: item.location.lng,
                                raw: item
                            });
                        });

                        // 检查是否还有下一页：当前页结果数量等于pageSize，且未达到最大页数
                        const hasMore = result.poiList.pois.length >= pageSize && page < maxPages;
                        if (hasMore) {
                            currentPage++;
                            setTimeout(() => {
                                searchPage(currentPage);
                            }, 200);
                        } else {
                            callback(allPois);
                        }
                    } else {
                        // 搜索失败或无结果，返回已收集的结果
                        callback(allPois);
                    }
                });
            } catch (e) {
                console.error(`[AMapWrapper] 搜索关键词"${keyword}"第${page}页失败:`, e);
                callback(allPois);
            }
        }

        searchPage(1);
    },

    /**
     * 判断点是否在边界内
     */
    isPointInBounds(point, bounds) {
        return point.lng >= bounds.sw.lng && point.lng <= bounds.ne.lng &&
               point.lat >= bounds.sw.lat && point.lat <= bounds.ne.lat;
    },

    /**
     * POI去重
     */
    deduplicatePois(pois) {
        const seen = {};
        return pois.filter(poi => {
            if (!poi.uid) return true;
            if (seen[poi.uid]) return false;
            seen[poi.uid] = true;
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
        return `经度: ${sw.lng.toFixed(4)}~${ne.lng.toFixed(4)}, 纬度: ${sw.lat.toFixed(4)}~${ne.lat.toFixed(4)}`;
    },

    /**
     * 定位到指定坐标
     */
    centerTo(lng, lat, zoom) {
        if (!this.map) return;
        this.map.setCenter([lng, lat]);
        if (zoom) {
            this.map.setZoom(zoom);
        }
    },

    /**
     * 搜索地点并定位
     */
    searchLocation(keyword) {
        return new Promise((resolve, reject) => {
            if (!this.map) {
                reject(new Error('地图未初始化'));
                return;
            }

            const geocoder = new AMap.Geocoder({
                city: '全国'
            });

            geocoder.getLocation(keyword, (status, result) => {
                if (status === 'complete' && result.geocodes && result.geocodes.length > 0) {
                    const location = result.geocodes[0].location;
                    this.centerTo(location.lng, location.lat, 15);
                    resolve({
                        lng: location.lng,
                        lat: location.lat,
                        name: keyword
                    });
                } else {
                    reject(new Error('未找到该地点'));
                }
            });
        });
    },

    /**
     * 获取当前缩放级别
     */
    getZoom() {
        if (!this.map) return 0;
        return this.map.getZoom();
    },

    /**
     * 销毁地图
     */
    destroy() {
        if (this.map) {
            this.map.destroy();
            this.map = null;
        }
        this.mouseTool = null;
        this.currentRectangle = null;
        this._markers = [];
        this._selectedMarkers = [];
        this.loaded = false;
    }
};