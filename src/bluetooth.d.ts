/// <reference types="web-bluetooth" />

declare global {
  interface Navigator {
    bluetooth: Bluetooth;
  }
}

export {};
