import BackgroundUploadService from '../BackgroundUploadService';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Mock dependencies
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
}));

jest.mock('expo-file-system', () => ({
    cacheDirectory: 'file://cache/',
    writeAsStringAsync: jest.fn(),
    readAsStringAsync: jest.fn(),
    EncodingType: { Base64: 'base64' }
}));

global.fetch = jest.fn();
global.FormData = class {
    append = jest.fn();
};

describe('BackgroundUploadService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        BackgroundUploadService.queue = [];
        BackgroundUploadService.isUploading = false;
    });

    it('should load queue from storage on init', async () => {
        const mockQueue = JSON.stringify([{ id: '1', filename: 'test.jpg' }]);
        AsyncStorage.getItem.mockResolvedValueOnce(mockQueue);

        await BackgroundUploadService.loadQueue();

        expect(AsyncStorage.getItem).toHaveBeenCalledWith('UPLOAD_QUEUE');
        expect(BackgroundUploadService.queue.length).toBe(1);
    });

    it('should add photo to queue and save', async () => {
        AsyncStorage.getItem.mockImplementation((key) => {
            if (key === 'ACTIVE_EVENT_ID') return Promise.resolve('123');
            return Promise.resolve(null);
        });

        const photo = { uri: 'file://test.jpg', filename: 'test.jpg' };
        await BackgroundUploadService.addToQueue(photo);

        expect(BackgroundUploadService.queue.length).toBe(1);
        expect(BackgroundUploadService.queue[0].eventId).toBe('123');
        expect(AsyncStorage.setItem).toHaveBeenCalled();
    });

    it('should process queue and upload', async () => {
        BackgroundUploadService.queue = [{
            id: '1',
            uri: 'file://img.jpg',
            filename: 'img.jpg',
            eventId: '100'
        }];

        global.fetch.mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({ success: true })
        });

        const emitSpy = jest.spyOn(BackgroundUploadService, 'emit');

        await BackgroundUploadService.processQueue();

        expect(global.fetch).toHaveBeenCalledWith(
            expect.stringContaining('/api/events/100/photos'),
            expect.any(Object)
        );
        expect(emitSpy).toHaveBeenCalledWith('upload_success', expect.objectContaining({ filename: 'img.jpg' }));
        expect(BackgroundUploadService.queue.length).toBe(0);
    });
});
