/**
 * 导出工具：JSON、CSV导出
 */

const ExportUtil = {
    /**
     * 导出为JSON文件并下载
     * @param {object} data - 数据对象
     * @param {string} filename - 文件名
     */
    exportJSON(data, filename = 'data.json') {
        const jsonStr = JSON.stringify(data, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        this.downloadBlob(blob, filename);
    },

    /**
     * 导出为CSV文件并下载
     * @param {Array} data - 数据数组
     * @param {Array} columns - 列配置 [{key, label}]
     * @param {string} filename - 文件名
     */
    exportCSV(data, columns, filename = 'data.csv') {
        // 生成表头
        const headers = columns.map(col => col.label);
        let csvContent = headers.join(',') + '\n';

        // 生成数据行
        data.forEach(row => {
            const values = columns.map(col => {
                let value = row[col.key] || '';
                // 处理包含逗号或引号的字段
                if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
                    value = '"' + value.replace(/"/g, '""') + '"';
                }
                return value;
            });
            csvContent += values.join(',') + '\n';
        });

        // 添加BOM，解决Excel中文乱码问题
        const BOM = '\uFEFF';
        const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
        this.downloadBlob(blob, filename);
    },

    /**
     * 下载Blob文件
     * @param {Blob} blob 
     * @param {string} filename 
     */
    downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    },

    /**
     * 格式化时间戳为日期字符串
     * @param {number} timestamp 
     */
    formatDate(timestamp) {
        if (!timestamp) return '-';
        const date = new Date(timestamp);
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        const h = String(date.getHours()).padStart(2, '0');
        const min = String(date.getMinutes()).padStart(2, '0');
        return `${y}-${m}-${d} ${h}:${min}`;
    }
};
