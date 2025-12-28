import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Image, ActivityIndicator, Alert, TouchableOpacity, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { API_BASE_URL } from '../config/api';

export default function EventQrCodeScreen({ route, navigation }) {
    const { eventId, eventName } = route.params;
    const [qrImage, setQrImage] = useState(null);
    const [localUri, setLocalUri] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        fetchQrCode();
    }, []);

    const fetchQrCode = async () => {
        try {
            const token = await AsyncStorage.getItem('authToken');

            if (!token) {
                console.error('No auth token found');
                Alert.alert('Error', 'User not authenticated. Please login again.');
                setIsLoading(false);
                return;
            }

            const response = await fetch(`${API_BASE_URL}/admin/events/${eventId}/qr`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                },
            });

            if (!response.ok) {
                const text = await response.text();
                console.error('QR Fetch Error:', text);
                throw new Error('Failed to load QR code');
            }

            const blob = await response.blob();
            const reader = new FileReader();
            reader.onloadend = async () => {
                const base64data = reader.result;
                if (!base64data) {
                    setIsLoading(false);
                    return;
                }

                setQrImage(base64data);

                // Save to file system for sharing
                try {
                    // Extract base64 part. Support both data URI formats just in case.
                    const base64Code = base64data.split('data:application/octet-stream;base64,')[1] || base64data.split('base64,')[1];

                    if (base64Code) {
                        const filename = FileSystem.cacheDirectory + `qr_${eventId}.png`;
                        // FIXED: Use string 'base64' directly to avoid undefined enum error
                        await FileSystem.writeAsStringAsync(filename, base64Code, {
                            encoding: 'base64',
                        });
                        setLocalUri(filename);
                    }
                } catch (saveErr) {
                    console.warn("Failed to save local QR file:", saveErr);
                }
                setIsLoading(false);
            };

            reader.onerror = (e) => {
                console.error("FileReader failed", e);
                setIsLoading(false);
            };

            reader.readAsDataURL(blob);
        } catch (error) {
            console.error('Error fetching QR code:', error);
            Alert.alert('Error', 'Failed to load QR code');
            setIsLoading(false);
        }
    };

    const handleShare = async () => {
        if (!localUri) return;
        if (!(await Sharing.isAvailableAsync())) {
            Alert.alert('Error', 'Sharing is not available on this device');
            return;
        }
        await Sharing.shareAsync(localUri);
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.title}>Event QR Code</Text>
                <View style={{ width: 40 }} />
            </View>

            <View style={styles.content}>
                <Text style={styles.eventName}>{eventName}</Text>
                <Text style={styles.instruction}>Scan to access Event Gallery</Text>

                <View style={styles.qrCard}>
                    {isLoading ? (
                        <ActivityIndicator size="large" color="#2196F3" />
                    ) : qrImage ? (
                        <Image source={{ uri: qrImage }} style={styles.qrImage} />
                    ) : (
                        <View style={styles.errorContainer}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={48} color="#F44336" />
                            <Text style={styles.errorText}>Failed to load QR Code</Text>
                            <TouchableOpacity style={styles.retryButton} onPress={fetchQrCode}>
                                <Text style={styles.retryText}>Retry</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                {!isLoading && qrImage && (
                    <TouchableOpacity style={styles.shareButton} onPress={handleShare}>
                        <MaterialCommunityIcons name="share-variant" size={20} color="#fff" />
                        <Text style={styles.shareButtonText}>Share QR Code</Text>
                    </TouchableOpacity>
                )}

                <View style={styles.infoCard}>
                    <MaterialCommunityIcons name="information" size={24} color="#2196F3" />
                    <Text style={styles.infoText}>
                        Guests can scan this code to find their photos using Face Recognition instantly.
                    </Text>
                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#121212' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
        backgroundColor: '#1E1E1E',
        borderBottomWidth: 1,
        borderBottomColor: '#333',
    },
    backButton: { padding: 8 },
    title: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
    content: { flex: 1, alignItems: 'center', padding: 24 },
    eventName: { fontSize: 24, fontWeight: 'bold', color: '#fff', marginBottom: 8, textAlign: 'center' },
    instruction: { fontSize: 16, color: '#aaa', marginBottom: 32 },
    qrCard: {
        width: 300,
        height: 300,
        backgroundColor: '#fff',
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        marginBottom: 32,
        padding: 20,
    },
    qrImage: { width: '100%', height: '100%' },
    errorContainer: { alignItems: 'center' },
    errorText: { color: '#666', marginTop: 8, marginBottom: 16 },
    retryButton: { paddingHorizontal: 20, paddingVertical: 10, backgroundColor: '#2196F3', borderRadius: 8 },
    retryText: { color: '#fff', fontWeight: 'bold' },
    shareButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#2196F3',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 30,
        marginBottom: 32,
        elevation: 4,
    },
    shareButtonText: { color: '#fff', fontWeight: 'bold', marginLeft: 8, fontSize: 16 },
    infoCard: {
        flexDirection: 'row',
        backgroundColor: '#1E1E1E',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        width: '100%',
        borderLeftWidth: 4,
        borderLeftColor: '#2196F3',
    },
    infoText: { flex: 1, marginLeft: 12, color: '#ddd', lineHeight: 20 },
});
