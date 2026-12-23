using System;
using System.Threading;
using System.Linq;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.Advertisement;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Storage.Streams;

// One short-lived watcher or one GATT session. Only hex frames cross stdin.
class NexusBle {
 static int Main(string[] args) {
   try { Run(args); return 0; }
   catch(Exception e) { Console.Error.WriteLine(e.Message); return 1; }
 }
 static T Wait<T>(Windows.Foundation.IAsyncOperation<T> operation) {
   while(operation.Status==Windows.Foundation.AsyncStatus.Started) Thread.Sleep(40);
   return operation.GetResults();
 }
 static void Run(string[] args) {
   var adapter = Wait(BluetoothAdapter.GetDefaultAsync());
   if(adapter==null || !adapter.IsLowEnergySupported) throw new Exception("Bluetooth LE indisponible");
   if(args[0]=="scan"){
     var watcher=new BluetoothLEAdvertisementWatcher();
     watcher.ScanningMode=BluetoothLEScanningMode.Active;
     watcher.Received+=(sender,e)=>{
       var name=e.Advertisement.LocalName;
       if(name!=null && name.ToUpperInvariant().Contains("H613D"))
         Console.WriteLine(e.BluetoothAddress.ToString("X12"));
     };
     watcher.Start();
     Thread.Sleep(6500);
     if(watcher.Status!=BluetoothLEAdvertisementWatcherStatus.Started) throw new Exception("Activez le Bluetooth Windows et autorisez son utilisation.");
     watcher.Stop();
     return;
   }
   using(var device=Wait(BluetoothLEDevice.FromBluetoothAddressAsync(Convert.ToUInt64(args[0],16)))){
     if(device==null) throw new Exception("Bandeau inaccessible. Relancez la recherche.");
     var services=Wait(device.GetGattServicesAsync(BluetoothCacheMode.Uncached));
     var target=services.Services.FirstOrDefault(s=>s.Uuid==new Guid("00010203-0405-0607-0809-0a0b0c0d1910"));
     foreach(var other in services.Services) if(other!=target) other.Dispose();
     if(target==null) throw new Exception("Service Govee inaccessible : "+services.Status);
     using(var service=target){
       var chars=Wait(service.GetCharacteristicsForUuidAsync(new Guid("00010203-0405-0607-0809-0a0b0c0d2b11"),BluetoothCacheMode.Uncached));
       if(chars.Status!=GattCommunicationStatus.Success || chars.Characteristics.Count==0) throw new Exception("Profil GATT incompatible");
       var c=chars.Characteristics[0];
       var mode=c.CharacteristicProperties.HasFlag(GattCharacteristicProperties.Write)?GattWriteOption.WriteWithResponse:GattWriteOption.WriteWithoutResponse;
       if(mode==GattWriteOption.WriteWithoutResponse && !c.CharacteristicProperties.HasFlag(GattCharacteristicProperties.WriteWithoutResponse)) throw new Exception("Ecriture GATT indisponible");
       device.ConnectionStatusChanged+=(d,e)=>{if(d.ConnectionStatus==BluetoothConnectionStatus.Disconnected) Environment.Exit(2);};
       if(device.ConnectionStatus!=BluetoothConnectionStatus.Connected) throw new Exception("Connexion perdue");
       Console.WriteLine("READY");
       string line;
       while(!String.IsNullOrEmpty(line=Console.ReadLine())){
         if(line.Length!=40) throw new Exception("Trame invalide");
         using(var writer=new DataWriter()){
           for(int i=0;i<40;i+=2) writer.WriteByte(Convert.ToByte(line.Substring(i,2),16));
           var status=Wait(c.WriteValueAsync(writer.DetachBuffer(),mode));
           if(status!=GattCommunicationStatus.Success) throw new Exception("GATT: "+status);
           Console.WriteLine("SENT");
         }
       }
     }
   }
 }
}
