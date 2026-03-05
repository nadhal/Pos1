export class BluetoothPrinter {
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;

  async connect() {
    try {
      this.device = await navigator.bluetooth.requestDevice({
        filters: [{ services: ['000018f0-0000-1000-8000-00805f9b34fb'] }], // Common thermal printer service
        optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb']
      });

      const server = await this.device.gatt?.connect();
      const service = await server?.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
      const characteristics = await service?.getCharacteristics();
      
      // Find the writable characteristic
      this.characteristic = characteristics?.find(c => c.properties.write || c.properties.writeWithoutResponse) || null;
      
      return true;
    } catch (error) {
      console.error('Bluetooth connection failed:', error);
      return false;
    }
  }

  async print(text: string) {
    if (!this.characteristic) return false;
    
    try {
      const encoder = new TextEncoder();
      const data = encoder.encode(text + '\n\n\n');
      
      // Bluetooth MTU (Maximum Transmission Unit) is typically small (e.g., 20-512 bytes)
      // We chunk the data to ensure it's sent correctly
      const CHUNK_SIZE = 20; 
      for (let i = 0; i < data.length; i += CHUNK_SIZE) {
        const chunk = data.slice(i, i + CHUNK_SIZE);
        await this.characteristic.writeValue(chunk);
        // Small delay to allow printer to process the chunk
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      
      return true;
    } catch (error) {
      console.error('Printing failed:', error);
      return false;
    }
  }

  isConnected() {
    return !!this.characteristic;
  }
}

export const printer = new BluetoothPrinter();
