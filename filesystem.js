// Export for use in Node.js or browser
if (typeof module !== 'undefined' && module.exports) {
    module.exports = FileSystem;
} else {
    window.FileSystem = FileSystem;
}class FileSystem {
    constructor() {
        this.root = { type: 'directory', name: 'root', parent: null, children: {}, permissions: { read: true, write: true }, content: {} };
        this.currentDir = this.root;
        this.blocks = new Array(100).fill(null); // Simulated disk blocks
    }

    // Create file or directory
    create(name, type, content = '', allocationMethod = 'contiguous') {
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return { success: false, message: 'Invalid name' };
        }
        if (this.currentDir.children[name]) {
            return { success: false, message: 'Item already exists' };
        }
        if (!this.currentDir.permissions.write) {
            return { success: false, message: 'Write permission denied' };
        }
        if (!['file', 'directory'].includes(type)) {
            return { success: false, message: 'Invalid type' };
        }

        const item = { type, name, permissions: { read: true, write: true } };
        if (type === 'file') {
            item.content = content;
            item.allocationMethod = ['contiguous', 'linked', 'indexed'].includes(allocationMethod) ? allocationMethod : 'contiguous';
            item.blocks = this.allocateBlocks(content.length, item.allocationMethod);
            if (!item.blocks) {
                return { success: false, message: 'No space available' };
            }
        } else {
            item.children = {};
            item.content = {}; // Directory can store content as key-value pairs
            item.parent = this.currentDir; // Add reference to parent directory
        }
        this.currentDir.children[name] = item;
        return { success: true, message: `${type} created successfully` };
    }

    // Read file or directory
    read(name) {
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return { success: false, message: 'Invalid name' };
        }
        const item = this.currentDir.children[name];
        if (!item) {
            return { success: false, message: 'Item not found' };
        }
        if (!item.permissions.read) {
            return { success: false, message: 'Read permission denied' };
        }
        if (item.type === 'file') {
            return { 
                success: true, 
                type: 'file',
                content: item.content,
                allocationMethod: item.allocationMethod,
                permissions: item.permissions 
            };
        } else {
            const contents = Object.keys(item.children).map(childName => {
                const child = item.children[childName];
                return {
                    name: childName,
                    type: child.type,
                    permissions: child.permissions,
                    allocationMethod: child.type === 'file' ? child.allocationMethod : null
                };
            });
            return { 
                success: true, 
                type: 'directory',
                contents,
                directoryContent: item.content, // Added directory content
                permissions: item.permissions,
                message: 'Directory contents retrieved' 
            };
        }
    }

    // Write to file or update directory
    write(name, contentOrOperation, additionalData = null) {
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return { success: false, message: 'Invalid name' };
        }
        const item = this.currentDir.children[name];
        if (!item) {
            return { success: false, message: 'Item not found' };
        }
        if (!item.permissions.write) {
            return { success: false, message: 'Write permission denied' };
        }
        
        if (item.type === 'file') {
            // For files: update content
            if (typeof contentOrOperation !== 'string') {
                return { success: false, message: 'Invalid file content' };
            }
            item.blocks.forEach(i => this.blocks[i] = null);
            item.blocks = this.allocateBlocks(contentOrOperation.length, item.allocationMethod);
            if (!item.blocks) {
                return { success: false, message: 'No space available' };
            }
            item.content = contentOrOperation;
            return { success: true, message: 'File updated' };
        } else {
            // For directories: support operations like rename, modify attributes, or store content
            if (contentOrOperation === 'rename') {
                if (!additionalData || typeof additionalData !== 'string' || additionalData.trim() === '') {
                    return { success: false, message: 'Invalid new directory name' };
                }
                if (this.currentDir.children[additionalData]) {
                    return { success: false, message: 'New name already exists' };
                }
                item.name = additionalData;
                this.currentDir.children[additionalData] = item;
                delete this.currentDir.children[name];
                return { success: true, message: 'Directory renamed' };
            } else if (contentOrOperation === 'updatePermissions') {
                if (!additionalData || typeof additionalData !== 'object') {
                    return { success: false, message: 'Invalid permissions data' };
                }
                item.permissions = { ...item.permissions, ...additionalData };
                return { success: true, message: 'Directory permissions updated' };
            } else if (contentOrOperation === 'writeContent') {
                // Write content to directory as key-value store
                if (!additionalData || !additionalData.key || additionalData.value === undefined) {
                    return { success: false, message: 'Invalid directory content data (requires key and value)' };
                }
                item.content[additionalData.key] = additionalData.value;
                return { success: true, message: 'Directory content updated' };
            } else if (contentOrOperation === 'deleteContent') {
                // Delete content from directory by key
                if (!additionalData || typeof additionalData !== 'string') {
                    return { success: false, message: 'Invalid key for deletion' };
                }
                if (!(additionalData in item.content)) {
                    return { success: false, message: 'Key not found in directory content' };
                }
                delete item.content[additionalData];
                return { success: true, message: 'Directory content key deleted' };
            } else if (typeof contentOrOperation === 'object') {
                // Direct content update (object with multiple key-value pairs)
                if (contentOrOperation === null) {
                    return { success: false, message: 'Invalid directory content' };
                }
                item.content = { ...contentOrOperation };
                return { success: true, message: 'Directory content replaced' };
            } else {
                return { success: false, message: 'Invalid directory operation' };
            }
        }
    }

    // Delete file or directory
    delete(name) {
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return { success: false, message: 'Invalid name' };
        }
        const item = this.currentDir.children[name];
        if (!item) {
            return { success: false, message: 'Item not found' };
        }
        if (!this.currentDir.permissions.write) {
            return { success: false, message: 'Write permission denied on parent directory' };
        }
        if (item.type === 'file') {
            item.blocks.forEach(i => this.blocks[i] = null);
        } else if (Object.keys(item.children).length > 0) {
            return { success: false, message: 'Directory not empty' };
        }
        delete this.currentDir.children[name];
        return { success: true, message: 'Item deleted' };
    }

    // Search items in current directory
    search(query) {
        if (!query || typeof query !== 'string' || query.trim() === '') {
            return { success: false, message: 'Invalid query' };
        }
        const results = [];
        for (const name in this.currentDir.children) {
            const item = this.currentDir.children[name];
            if (item.permissions.read && name.toLowerCase().includes(query.toLowerCase())) {
                results.push({ name, type: item.type });
            }
        }
        return { success: true, results };
    }

    // Set permissions for file or directory
    setPermissions(name, read, write) {
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return { success: false, message: 'Invalid name' };
        }
        const item = this.currentDir.children[name];
        if (!item) {
            return { success: false, message: 'Item not found' };
        }
        item.permissions.read = !!read;
        item.permissions.write = !!write;
        return { success: true, message: 'Permissions updated' };
    }

    // Change current directory
    changeDirectory(name) {
        if (!name || typeof name !== 'string') {
            return { success: false, message: 'Invalid name' };
        }
        
        // Handle special directory navigation
        if (name === '..') {
            if (this.currentDir.parent) {
                this.currentDir = this.currentDir.parent;
                return { success: true, message: 'Moved to parent directory' };
            }
            return { success: false, message: 'Already at root' };
        }
        
        if (name === '/') {
            this.currentDir = this.root;
            return { success: true, message: 'Moved to root directory' };
        }
        
        // Handle absolute paths
        if (name.startsWith('/')) {
            let parts = name.split('/').filter(p => p);
            let dir = this.root;
            
            for (const part of parts) {
                if (!dir.children[part] || dir.children[part].type !== 'directory') {
                    return { success: false, message: `Directory not found: ${part}` };
                }
                if (!dir.children[part].permissions.read) {
                    return { success: false, message: `Read permission denied: ${part}` };
                }
                dir = dir.children[part];
            }
            
            this.currentDir = dir;
            return { success: true, message: `Changed to directory ${name}` };
        }
        
        // Handle relative paths
        const parts = name.split('/').filter(p => p);
        let dir = this.currentDir;
        
        for (const part of parts) {
            if (part === '..') {
                if (dir.parent) {
                    dir = dir.parent;
                } else {
                    return { success: false, message: 'Cannot go above root' };
                }
            } else {
                if (!dir.children[part]) {
                    return { success: false, message: `Directory not found: ${part}` };
                }
                if (dir.children[part].type !== 'directory') {
                    return { success: false, message: `Not a directory: ${part}` };
                }
                if (!dir.children[part].permissions.read) {
                    return { success: false, message: `Read permission denied: ${part}` };
                }
                dir = dir.children[part];
            }
        }
        
        this.currentDir = dir;
        return { success: true, message: `Changed to directory ${name}` };
    }

    // List items in current directory
    list() {
        const items = [];
        for (const name in this.currentDir.children) {
            const item = this.currentDir.children[name];
            if (item.permissions.read) {
                items.push({
                    name,
                    type: item.type,
                    permissions: item.permissions,
                    allocationMethod: item.type === 'file' ? item.allocationMethod : null
                });
            }
        }
        return { success: true, items };
    }

    // Allocate blocks based on method
    allocateBlocks(size, method) {
        const blocksNeeded = Math.ceil(size / 10); // Assume 10 bytes per block
        let allocatedBlocks = [];

        if (method === 'contiguous') {
            let start = -1;
            let count = 0;
            for (let i = 0; i < this.blocks.length; i++) {
                if (this.blocks[i] === null) {
                    if (start === -1) start = i;
                    count++;
                    if (count === blocksNeeded) {
                        for (let j = start; j < start + blocksNeeded; j++) {
                            this.blocks[j] = true;
                            allocatedBlocks.push(j);
                        }
                        return allocatedBlocks;
                    }
                } else {
                    start = -1;
                    count = 0;
                }
            }
        } else if (method === 'linked') {
            for (let i = 0; i < this.blocks.length && allocatedBlocks.length < blocksNeeded; i++) {
                if (this.blocks[i] === null) {
                    this.blocks[i] = true;
                    allocatedBlocks.push(i);
                }
            }
        } else if (method === 'indexed') {
            const indexBlock = this.blocks.findIndex(b => b === null);
            if (indexBlock === -1) return null;
            this.blocks[indexBlock] = true;
            allocatedBlocks.push(indexBlock);
            for (let i = 0; i < this.blocks.length && allocatedBlocks.length < blocksNeeded + 1; i++) {
                if (this.blocks[i] === null && i !== indexBlock) {
                    this.blocks[i] = true;
                    allocatedBlocks.push(i);
                }
            }
        }
        if (allocatedBlocks.length < blocksNeeded) {
            allocatedBlocks.forEach(i => this.blocks[i] = null);
            return null;
        }
        return allocatedBlocks;
    }

    // Get current directory path
    getCurrentPath() {
        let path = [];
        let current = this.currentDir;
        
        while (current) {
            path.unshift(current.name);
            current = current.parent;
        }
        
        // Format path as a string
        const pathString = '/' + path.join('/');
        return { success: true, path: pathString };
    }
}