import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Alert,
    ActivityIndicator,
    TextInput,
    Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { StorageAccessFramework } from 'expo-file-system';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../config/api';

/**
 * Photo Upload Screen for Photographers
 * Supports:
 * 1. Event Selection
 * 2. Gallery Selection (Multi-select)
 * 3. Folder Selection (Bulk Import via StorageAccessFramework on Android)
 */
export default function PhotoUploadScreen({ route, navigation }) {
    // If eventId passed from navigation (EventSelectionScreen), use it
    const { eventId: paramEventId, eventName: paramEventName } = route?.params || {};

    const [selectedEvent, setSelectedEvent] = useState(null);
    const [events, setEvents] = useState([]);
    const [isLoadingEvents, setIsLoadingEvents] = useState(false);

    const [selectedPhotos, setSelectedPhotos] = useState([]);
    const [isUploading, setIsUploading] = useState(false);

    // Initialize state based on params
    useEffect(() => {
        if (paramEventId) {
            setSelectedEvent({ id: paramEventId, name: paramEventName || 'Selected Event' });
        } else {
            loadEvents();
        }
    }, [paramEventId]);

    const loadEvents = async () => {
        try {
            setIsLoadingEvents(true);
            const token = await AsyncStorage.getItem('authToken');
            const response = await fetch(`${API_BASE_URL}/photographer/events`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) throw new Error('Failed to fetch events');

            const data = await response.json();
            setEvents(data);
        } catch (error) {
            console.error('Error loading events:', error);
            Alert.alert('Error', 'Failed to load events. Please retry.');
        } finally {
            setIsLoadingEvents(false);
        }
    };

    const handleSelectEvent = (event) => {
        setSelectedEvent(event);
    };

    const handleChangeEvent = () => {
        setSelectedEvent(null);
        setSelectedPhotos([]);
        // Reload events if needed, or just switch view
        if (events.length === 0) loadEvents();
    };

    const handlePickImages = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: 'images',
                allowsMultiple: true,
                quality: 0.8,
            });

            if (!result.canceled) {
                const newPhotos = result.assets.map(asset => ({
                    uri: asset.uri,
                    fileName: asset.fileName || asset.uri.split('/').pop(),
                    type: asset.mimeType || 'image/jpeg'
                }));
                setSelectedPhotos(prev => [...prev, ...newPhotos]);
            }
        } catch (error) {
            Alert.alert('Error', 'Failed to pick images');
            console.log(error);
        }
    };

    const handlePickFolder = async () => {
        // ANDROID: Use StorageAccessFramework to read entire directory if available
        // StorageAccessFramework is not available in Expo Go without a dev build
        if (Platform.OS === 'android' && StorageAccessFramework) {
            try {
                const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync();

                if (permissions.granted) {
                    const uri = permissions.directoryUri;
                    // Read all files in the directory
                    const files = await StorageAccessFramework.readDirectoryAsync(uri);

                    // Filter for images
                    const imageFiles = files.filter(fileUri => {
                        const decodedUri = decodeURIComponent(fileUri);
                        const lower = decodedUri.toLowerCase();
                        return lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || lower.endsWith('.heic');
                    });

                    if (imageFiles.length === 0) {
                        Alert.alert('Info', 'No images found in this folder.');
                        return;
                    }

                    const newPhotos = imageFiles.map(fileUri => ({
                        uri: fileUri,
                        fileName: decodeURIComponent(fileUri.split('/').pop()),
                        type: 'image/jpeg' // Default assumption
                    }));

                    setSelectedPhotos(prev => [...prev, ...newPhotos]);
                    Alert.alert('Success', `Imported ${newPhotos.length} photos from folder.`);
                    return; // Return early if successful
                }
            } catch (error) {
                console.log(error);
                Alert.alert('Error', 'Failed to read directory.');
            }
            // If failed inside try/catch, might want to fall through or just stop. 
            // Here we return if we attempted SAF.
            return;
        } else if (Platform.OS === 'android') {
            // Fallback message for Expo Go users
            Alert.alert(
                "Expo Go Limitation",
                "Full folder access is not supported in Expo Go. Switching to file selector. You can still select multiple files."
            );
        }

        // IOS / OTHERS / Expo Go Fallback: Use DocumentPicker (Select multiple files)
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['image/jpeg', 'image/png', 'image/jpg'],
                multiple: true,
                copyToCacheDirectory: true
            });

            if (!result.canceled) {
                const newPhotos = result.assets.map(asset => ({
                    uri: asset.uri,
                    fileName: asset.name,
                    type: asset.mimeType || 'image/jpeg'
                }));
                setSelectedPhotos(prev => [...prev, ...newPhotos]);
            }
        } catch (error) {
            Alert.alert('Error', 'Failed to pick from folder');
            console.log(error);
        }
    };

    const handleUpload = async () => {
        if (!selectedEvent) {
            Alert.alert('Error', 'No event selected');
            return;
        }

        if (selectedPhotos.length === 0) {
            Alert.alert('Warning', 'Please select at least one photo');
            return;
        }

        try {
            setIsUploading(true);
            const token = await AsyncStorage.getItem('authToken');

            // Sequential upload
            let successCount = 0;
            let failCount = 0;

            for (const photo of selectedPhotos) {
                const formData = new FormData();
                formData.append('file', {
                    uri: photo.uri,
                    name: photo.fileName || `photo_${Date.now()}.jpg`,
                    type: photo.type || 'image/jpeg',
                });

                try {
                    const response = await fetch(`${API_BASE_URL}/photographer/events/${selectedEvent.id}/photos`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'multipart/form-data',
                        },
                        body: formData,
                    });

                    if (!response.ok) throw new Error('Upload failed');
                    successCount++;
                } catch (e) {
                    console.error("Upload fail:", e);
                    failCount++;
                }
            }

            if (failCount === 0) {
                Alert.alert('Success', `All ${successCount} photos uploaded successfully!`);
                setSelectedPhotos([]);
            } else {
                Alert.alert('Partial Success', `${successCount} uploaded. ${failCount} failed.`);
                setSelectedPhotos([]);
            }

        } catch (error) {
            Alert.alert('Error', 'Global upload error occurred');
            console.error('Upload error:', error);
        } finally {
            setIsUploading(false);
        }
    };

    const handleRemovePhoto = (index) => {
        setSelectedPhotos(prev => prev.filter((_, i) => i !== index));
    };

    // RENDER: Event Selection List
    if (!selectedEvent) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.title}>Select Event</Text>
                    <Text style={styles.subtitle}>Choose an event to upload photos to</Text>
                </View>

                {isLoadingEvents ? (
                    <View style={styles.center}>
                        <ActivityIndicator size="large" color="#667eea" />
                    </View>
                ) : (
                    <FlatList
                        data={events}
                        keyExtractor={(item) => item.id.toString()}
                        contentContainerStyle={styles.listContent}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={styles.eventCard}
                                onPress={() => handleSelectEvent(item)}
                            >
                                <View style={styles.eventIcon}>
                                    <MaterialCommunityIcons name="calendar-clock" size={24} color="#667eea" />
                                </View>
                                <View style={styles.eventInfo}>
                                    <Text style={styles.eventName}>{item.name}</Text>
                                    <Text style={styles.eventDate}>{item.date || 'Date not set'}</Text>
                                </View>
                                <MaterialCommunityIcons name="chevron-right" size={24} color="#ccc" />
                            </TouchableOpacity>
                        )}
                        ListEmptyComponent={
                            <View style={styles.center}>
                                <Text style={styles.emptyText}>No events assigned to you.</Text>
                            </View>
                        }
                    />
                )}
            </SafeAreaView>
        );
    }

    // RENDER: Upload Interface
    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <View style={styles.headerTop}>
                    <Text style={styles.title}>Upload Photos</Text>
                    <TouchableOpacity onPress={handleChangeEvent} style={styles.changeEventBtn}>
                        <Text style={styles.changeEventText}>Change Event</Text>
                    </TouchableOpacity>
                </View>
                <View style={styles.eventBadge}>
                    <MaterialCommunityIcons name="calendar-check" size={16} color="white" />
                    <Text style={styles.eventBadgeText}>{selectedEvent.name}</Text>
                </View>
            </View>

            {selectedPhotos.length === 0 ? (
                <View style={styles.emptyState}>
                    <View style={styles.selectionButtons}>
                        <TouchableOpacity style={styles.bigUploadBtn} onPress={handlePickImages}>
                            <MaterialCommunityIcons name="image-multiple" size={40} color="#667eea" />
                            <Text style={styles.bigUploadText}>Select Photos</Text>
                            <Text style={styles.bigUploadSub}>Gallery Multi-select</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.bigUploadBtn} onPress={handlePickFolder}>
                            <MaterialCommunityIcons name="folder-multiple-image" size={40} color="#ff9800" />
                            <Text style={[styles.bigUploadText, { color: '#e65100' }]}>Select Folder</Text>
                            <Text style={styles.bigUploadSub}>Bulk Import (All)</Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.hintText}>Tip: Select Folder to import all images at once.</Text>
                </View>
            ) : (
                <FlatList
                    data={selectedPhotos}
                    keyExtractor={(item, index) => index.toString()}
                    contentContainerStyle={styles.photoList}
                    renderItem={({ item, index }) => (
                        <View style={styles.photoItem}>
                            <MaterialCommunityIcons name="image" size={24} color="#667eea" />
                            <Text style={styles.photoName} numberOfLines={1}>
                                {item.fileName || item.name || `Photo ${index + 1}`}
                            </Text>
                            <TouchableOpacity onPress={() => handleRemovePhoto(index)}>
                                <MaterialCommunityIcons name="close-circle" size={24} color="#ef5350" />
                            </TouchableOpacity>
                        </View>
                    )}
                />
            )}

            <View style={styles.footer}>
                <View style={styles.footerRow}>
                    <TouchableOpacity
                        style={[styles.outlineBtn, { flex: 0.2 }]}
                        onPress={handlePickImages}
                    >
                        <MaterialCommunityIcons name="image-plus" size={24} color="#667eea" />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.outlineBtn, { flex: 0.2 }]}
                        onPress={handlePickFolder}
                    >
                        <MaterialCommunityIcons name="folder-plus" size={24} color="#ff9800" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            styles.primaryBtn,
                            { flex: 1 },
                            (selectedPhotos.length === 0 || isUploading) && styles.disabledBtn
                        ]}
                        onPress={handleUpload}
                        disabled={selectedPhotos.length === 0 || isUploading}
                    >
                        {isUploading ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <MaterialCommunityIcons name="cloud-upload" size={20} color="white" style={{ marginRight: 8 }} />
                                <Text style={styles.primaryBtnText}>
                                    Upload {selectedPhotos.length > 0 ? `(${selectedPhotos.length})` : ''}
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8f9fa' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        backgroundColor: '#fff',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        elevation: 2,
    },
    headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { fontSize: 24, fontWeight: 'bold', color: '#1a1a1a' },
    subtitle: { fontSize: 14, color: '#666', marginTop: 4 },

    // Event List Styles
    listContent: { padding: 16 },
    eventCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#f0f0f0',
        elevation: 1,
    },
    eventIcon: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#eeefff',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    eventInfo: { flex: 1 },
    eventName: { fontSize: 16, fontWeight: '600', color: '#333' },
    eventDate: { fontSize: 12, color: '#888', marginTop: 2 },

    // Upload UI Styles
    eventBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#667eea',
        alignSelf: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        marginTop: 12,
        gap: 6
    },
    eventBadgeText: { color: 'white', fontWeight: '600', fontSize: 13 },
    changeEventText: { color: '#667eea', fontWeight: '600' },

    emptyState: { flex: 1, justifyContent: 'center', padding: 20 },
    selectionButtons: { flexDirection: 'row', gap: 16, justifyContent: 'center', flexWrap: 'wrap' },
    bigUploadBtn: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#fff',
        borderWidth: 2,
        borderColor: '#eee',
        borderStyle: 'dashed',
        borderRadius: 20,
        padding: 24,
        minWidth: 140,
        elevation: 1,
    },
    bigUploadText: { fontSize: 16, fontWeight: 'bold', color: '#667eea', marginTop: 12 },
    bigUploadSub: { fontSize: 12, color: '#999', marginTop: 4 },
    hintText: { textAlign: 'center', color: '#999', marginTop: 24, fontSize: 14 },

    photoList: { padding: 16 },
    photoItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        padding: 12,
        borderRadius: 10,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#eee',
    },
    photoName: { flex: 1, marginHorizontal: 12, color: '#333' },

    footer: { padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#eee' },
    footerRow: { flexDirection: 'row', gap: 12 },
    primaryBtn: {
        backgroundColor: '#40c351',
        height: 50,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 2,
    },
    outlineBtn: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#e0e0e0',
        height: 50,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    disabledBtn: { opacity: 0.5, backgroundColor: '#ccc' },
    primaryBtnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
    emptyText: { color: '#999', fontSize: 16 },
});
