import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

const QUEUE_KEY = 'UPLOAD_QUEUE';
const ACTIVE_EVENT_KEY = 'ACTIVE_EVENT_ID';

class BackgroundUploadService {
    constructor() {
        this.listeners = {};
        this.isUploading = false;
        this.isConnected = true; // Assume true initially or wait for listener
        this.queue = [];
        this.loadQueue();
        this.initNetworkListener();
    }

    initNetworkListener() {
        NetInfo.addEventListener(state => {
            const hasInternet = state.isConnected && state.isInternetReachable;
            // If status changed from false to true, trigger queue
            if (!this.isConnected && hasInternet) {
                console.log("Internet restored. Resuming uploads...");
                this.isConnected = true;
                this.processQueue();
            } else {
                this.isConnected = !!hasInternet;
            }
        });
    }

    async loadQueue() {
        const saved = await AsyncStorage.getItem(QUEUE_KEY);
        if (saved) {
            this.queue = JSON.parse(saved);
        }
    }

    async saveQueue() {
        await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    }

    async addToQueue(photo) {
        // photo: { uri, filename, timestamp }
        const eventId = await AsyncStorage.getItem(ACTIVE_EVENT_KEY);
        if (!eventId) {
            console.warn("No active event, cannot queue upload");
            return;
        }

        const task = {
            ...photo,
            eventId,
            status: 'pending',
            id: Date.now().toString()
        };

        this.queue.push(task);
        await this.saveQueue();
        this.processQueue();
    }

    async processQueue() {
        if (this.isUploading || this.queue.length === 0) return;

        if (!this.isConnected) {
            console.log("No internet connection. Waiting...");
            return;
        }

        this.isUploading = true;

        try {
            const task = this.queue[0]; // Process first
            if (!task) return;

            console.log("Uploading...", task.filename);

            // Construct FormData
            const formData = new FormData();
            formData.append('file', {
                uri: task.uri,
                name: task.filename,
                type: 'image/jpeg'
            });
            formData.append('timestamp', task.timestamp || Date.now());

            const token = await AsyncStorage.getItem('authToken');
            if (!token) {
                console.error("No auth token for background upload");
                this.isUploading = false;
                return;
            }

            // Using the centralized API_BASE_URL
            const { API_BASE_URL } = require('../config/api');
            const SERVER_URL = `${API_BASE_URL}/admin/events/${task.eventId}/photos`;

            const response = await fetch(SERVER_URL, {
                method: 'POST',
                body: formData,
                headers: {
                    'Content-Type': 'multipart/form-data',
                    'Authorization': `Bearer ${token}`,
                },
            });

            if (response.ok) {
                console.log("Upload success:", task.filename);
                // Remove from queue
                this.queue.shift();
                await this.saveQueue();

                this.emit('upload_success', { eventId: task.eventId, filename: task.filename });

                // Trigger next
                this.isUploading = false;
                this.processQueue();
            } else {
                console.error("Upload failed", response.status);
                this.isUploading = false;
                // Simple retry mechanism: keep it in queue, wait a bit?
                // For now, we'll just stop processing to avoid loops
                // In prod, move to end or retry counter
            }

        } catch (error) {
            console.error("Upload error", error);
            this.isUploading = false;
        }
    }

    async setActiveEvent(eventId) {
        await AsyncStorage.setItem(ACTIVE_EVENT_KEY, eventId);
    }

    async getActiveEvent() {
        return await AsyncStorage.getItem(ACTIVE_EVENT_KEY);
    }

    // Custom Event Emitter Implementation
    on(event, listener) {
        if (!this.listeners[event]) {
            this.listeners[event] = [];
        }
        this.listeners[event].push(listener);
    }

    off(event, listener) {
        if (!this.listeners[event]) return;
        this.listeners[event] = this.listeners[event].filter(l => l !== listener);
    }

    emit(event, data) {
        if (!this.listeners[event]) return;
        this.listeners[event].forEach(listener => listener(data));
    }
}

export default new BackgroundUploadService();
