import * as FileSystem from 'expo-file-system';
import Constants from 'expo-constants';

let TcpSocket;
let NetworkInfo;

try {
    TcpSocket = require('react-native-tcp-socket').default;
    NetworkInfo = require('react-native-network-info').NetworkInfo;
} catch (e) {
    console.warn("Native modules not found (likely running in Expo Go). FTP features will be mocked.");
}

class CameraSyncManager {
    constructor() {
        this.server = null;
        this.port = 2121;
        this.listeners = {};
        this.activeDataConnection = null;
        this.pasvServer = null;
        this.isListening = false;

        // Check if we are in Expo Go or if native modules failed to load
        this.isExpoGo = Constants.appOwnership === 'expo' || !TcpSocket;
    }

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

    async start() {
        if (this.isListening) return;

        if (this.isExpoGo) {
            console.log("Starting Mock FTP Server (Expo Go Mode)");
            this.isListening = true;
            this.emit('status', { running: true, port: this.port });

            // Simulate a connection and transfer after a few seconds for demo purposes
            setTimeout(() => {
                this.emit('photo_received', { filename: 'demo_photo.jpg', uri: null });
            }, 5000);
            return;
        }

        try {
            this.server = TcpSocket.createServer((socket) => {
                console.log('Client connected:', socket.address());
                socket.write('220 Service ready for new user.\r\n');

                socket.on('data', (data) => {
                    const msg = data.toString().trim();
                    console.log('Command received:', msg);
                    const [cmd, ...args] = msg.split(' ');
                    const arg = args.join(' ');
                    this.handleCommand(socket, cmd.toUpperCase(), arg);
                });

                socket.on('error', (error) => {
                    console.log('Socket error:', error);
                });

                socket.on('close', () => {
                    console.log('Client disconnected');
                });
            });

            this.server.listen({ port: this.port, host: '0.0.0.0' }, () => {
                console.log(`FTP Server listening on port ${this.port}`);
                this.isListening = true;
                this.emit('status', { running: true, port: this.port });
            });
        } catch (error) {
            console.error("Failed to start FTP server:", error);
            this.emit('status', { running: false, error: error.message });
        }
    }

    stop() {
        if (this.isExpoGo) {
            this.isListening = false;
            this.emit('status', { running: false });
            return;
        }

        if (this.server) {
            this.server.close();
            this.server = null;
        }
        if (this.pasvServer) {
            this.pasvServer.close();
            this.pasvServer = null;
        }
        this.isListening = false;
        this.emit('status', { running: false });
    }

    async handleCommand(socket, cmd, arg) {
        switch (cmd) {
            case 'USER':
                socket.write('331 User name okay, need password.\r\n');
                break;
            case 'PASS':
                socket.write('230 User logged in, proceed.\r\n');
                break;
            case 'SYST':
                socket.write('215 UNIX Type: L8\r\n');
                break;
            case 'FEAT':
                socket.write('211-Features:\r\n PASV\r\n211 End\r\n');
                break;
            case 'PWD':
                socket.write('257 "/" is current directory.\r\n');
                break;
            case 'TYPE':
                socket.write('200 Command okay.\r\n');
                break;
            case 'PASV':
                this.startPasvMode(socket);
                break;
            case 'STOR':
                this.handleStore(socket, arg);
                break;
            case 'QUIT':
                socket.write('221 Service closing control connection.\r\n');
                socket.end();
                break;
            default:
                socket.write('502 Command not implemented.\r\n');
        }
    }

    async startPasvMode(socket) {
        const ipAddress = await NetworkInfo.getIPV4Address();
        this.pasvServer = TcpSocket.createServer((dataSocket) => {
            console.log('Data connection established');
            this.activeDataConnection = dataSocket;
        });

        this.pasvServer.listen({ port: 0, host: '0.0.0.0' }, () => {
            const address = this.pasvServer.address();
            const port = address.port;
            const ipParts = ipAddress.split('.').join(',');
            const p1 = Math.floor(port / 256);
            const p2 = port % 256;
            socket.write(`227 Entering Passive Mode (${ipParts},${p1},${p2}).\r\n`);
        });
    }

    handleStore(socket, filename) {
        if (!this.activeDataConnection) {
            socket.write("425 Can't open data connection.\r\n");
            return;
        }

        socket.write('150 File status okay; about to open data connection.\r\n');

        const cleanFilename = filename.split('/').pop().replace(/["']/g, "");
        const fileUri = `${FileSystem.cacheDirectory}${Date.now()}_${cleanFilename}`;
        let chunks = [];

        this.activeDataConnection.on('data', (data) => {
            chunks.push(data);
        });

        this.activeDataConnection.on('end', async () => {
            console.log('File received, saving...');
            try {
                const totalBuffer = Buffer.concat(chunks);
                const base64 = totalBuffer.toString('base64');

                await FileSystem.writeAsStringAsync(fileUri, base64, {
                    encoding: FileSystem.EncodingType.Base64
                });

                console.log('File saved to:', fileUri);
                this.emit('photo_received', { uri: fileUri, filename: cleanFilename });
                socket.write('226 Closing data connection. Requested file action successful.\r\n');
            } catch (e) {
                console.error('Save failed', e);
                socket.write('451 Requested action aborted. Local error in processing.\r\n');
            } finally {
                this.activeDataConnection = null;
            }
        });

        this.activeDataConnection.on('error', (err) => {
            console.error("Data sock error", err);
            socket.write('451 Error.\r\n');
        });
    }
}

export default new CameraSyncManager();
