
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Switch, ScrollView, TouchableOpacity, Alert, Platform, Linking } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as IntentLauncher from 'expo-intent-launcher';
// import { NetworkInfo } from 'react-native-network-info'; // Moved to useEffect for Expo Go compatibility
import CameraSyncManager from '../services/CameraSyncManager';

const CameraSyncScreen = () => {
    const [isServerRunning, setIsServerRunning] = useState(false);
    const [ipAddress, setIpAddress] = useState('Loading...');
    const [logs, setLogs] = useState([]);
    const [port, setPort] = useState(2121);

    useEffect(() => {
        let NetworkInfo;
        try {
            NetworkInfo = require('react-native-network-info').NetworkInfo;
        } catch (e) {
            console.warn("NetworkInfo not found, using placeholder");
        }

        if (NetworkInfo) {
            NetworkInfo.getIPV4Address().then(ip => {
                setIpAddress(ip || 'Unknown');
            }).catch(() => setIpAddress('127.0.0.1 (Mock)'));
        } else {
            setIpAddress('127.0.0.1 (Expo Go)');
        }

        const updateStatus = (status) => {
            setIsServerRunning(status.running);
            if (status.port) setPort(status.port);
        };

        const addLog = (data) => {
            setLogs(prev => [`[${new Date().toLocaleTimeString()}]Recv: ${data.filename} `, ...prev].slice(0, 50));
        };

        CameraSyncManager.on('status', updateStatus);
        CameraSyncManager.on('photo_received', addLog);

        return () => {
            CameraSyncManager.off('status', updateStatus);
            CameraSyncManager.off('photo_received', addLog);
        };
    }, []);

    const toggleServer = async () => {
        if (isServerRunning) {
            CameraSyncManager.stop();
        } else {
            await CameraSyncManager.start();
        }
    };

    const openWifiSettings = async () => {
        if (Platform.OS === 'android') {
            await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.WIFI_SETTINGS);
        } else {
            Linking.openSettings();
        }
    };

    return (
        <ScrollView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>Camera Sync</Text>
            </View>

            <View style={styles.card}>
                <View style={styles.headerRow}>
                    <Text style={styles.cardTitle}>FTP Server Status</Text>
                    <TouchableOpacity onPress={openWifiSettings} style={styles.wifiButton}>
                        <MaterialCommunityIcons name="wifi" size={20} color="#2196F3" />
                        <Text style={styles.wifiButtonText}>Wi-Fi Settings</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.statusRow}>
                    <Text style={styles.label}>Server Status</Text>
                    <View style={styles.row}>
                        <Text style={[styles.value, { color: isServerRunning ? '#4CAF50' : '#F44336' }]}>
                            {isServerRunning ? 'RUNNING' : 'STOPPED'}
                        </Text>
                        <Switch
                            value={isServerRunning}
                            onValueChange={toggleServer}
                            trackColor={{ false: "#767577", true: "#81b0ff" }}
                            thumbColor={isServerRunning ? "#2196F3" : "#f4f3f4"}
                        />
                    </View>
                </View>
            </View>

            {isServerRunning && (
                <View style={styles.configCard}>
                    <Text style={styles.infoText}>Configure your Camera FTP with:</Text>
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>IP Address:</Text>
                        <Text style={styles.infoValue}>{ipAddress}</Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Port:</Text>
                        <Text style={styles.infoValue}>{port}</Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>User/Pass:</Text>
                        <Text style={styles.infoValue}>Any (Anonymous)</Text>
                    </View>
                </View>
            )}

            <View style={styles.logSection}>
                <Text style={styles.label}>Transfer Logs</Text>
                <ScrollView style={styles.logContainer}>
                    {logs.length === 0 ? (
                        <Text style={styles.emptyText}>No transfers yet...</Text>
                    ) : (
                        logs.map((log, index) => (
                            <Text key={index} style={styles.logText}>{log}</Text>
                        ))
                    )}
                </ScrollView>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#121212',
        padding: 16,
    },
    header: {
        marginBottom: 20,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#ffffff',
    },
    card: {
        backgroundColor: '#1E1E1E',
        borderRadius: 12,
        padding: 20,
        marginBottom: 16,
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 15,
        color: '#ffffff',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    wifiButton: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 8,
        backgroundColor: '#E3F2FD',
        borderRadius: 20,
    },
    wifiButtonText: {
        color: '#2196F3',
        fontWeight: '600',
        marginLeft: 4,
        fontSize: 12,
    },
    statusRow: {
        backgroundColor: '#1E1E1E',
        borderRadius: 12,
        padding: 20,
        marginBottom: 16,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
    },
    label: {
        color: '#AAAAAA',
        fontSize: 14,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    value: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    configCard: {
        backgroundColor: '#2C2C2E',
        borderRadius: 12,
        padding: 20,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#3A3A3C',
    },
    infoText: {
        color: '#ffffff',
        marginBottom: 12,
        fontWeight: '600',
    },
    infoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    infoLabel: {
        color: '#BBBBBB',
    },
    infoValue: {
        color: '#4CAF50',
        fontWeight: 'bold',
        fontFamily: 'monospace',
    },
    logSection: {
        flex: 1,
        backgroundColor: '#1E1E1E',
        borderRadius: 12,
        padding: 16,
    },
    logContainer: {
        marginTop: 10,
    },
    logText: {
        color: '#DDDDDD',
        marginBottom: 4,
        fontFamily: 'monospace',
        fontSize: 12,
    },
    emptyText: {
        color: '#555555',
        fontStyle: 'italic',
        textAlign: 'center',
        marginTop: 20,
    }
});

export default CameraSyncScreen;
