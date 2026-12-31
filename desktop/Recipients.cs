using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Microsoft.Win32;
using Obj=System.Collections.Generic.Dictionary<string,object>;

sealed partial class Wallet {
    Dictionary<string,string> contacts;
    string ContactsPath(){return InboxPath()+".contacts";}
    void LoadContacts(){
        if(contacts!=null)return;
        var path=ContactsPath();
        if(!File.Exists(path)){contacts=new Dictionary<string,string>();return;}
        var raw=ProtectedData.Unprotect(File.ReadAllBytes(path),Encoding.UTF8.GetBytes(account),DataProtectionScope.CurrentUser);
        try{
            contacts=codec.Deserialize<Dictionary<string,string>>(Encoding.UTF8.GetString(raw));
            if(contacts==null)throw new InvalidDataException();
        }finally{Array.Clear(raw,0,raw.Length);}
    }
    string ContactName(string address){
        try{
            LoadContacts();
            string label;
            return contacts.TryGetValue(address.ToLowerInvariant(),out label)?label:"";
        }catch{return "";}
    }
    bool SaveContact(string key,string label){
        var next=new Dictionary<string,string>(contacts);
        if(label==null)next.Remove(key);else next[key]=label;
        var path=ContactsPath();
        var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            var raw=Encoding.UTF8.GetBytes(codec.Serialize(next));
            try{
                var data=ProtectedData.Protect(raw,Encoding.UTF8.GetBytes(account),DataProtectionScope.CurrentUser);
                using(var f=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){f.Write(data,0,data.Length);f.Flush(true);}
                if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
                contacts=next;return true;
            }finally{Array.Clear(raw,0,raw.Length);if(File.Exists(temp))File.Delete(temp);}
        }catch{Notice("Could not save contacts. Check your Windows profile.",true);return false;}
    }
    void Contacts(string initial,string amount,Action back,string selected="",bool removing=false){
        try{LoadContacts();}catch{Notice("Saved contacts unavailable. Check your Windows profile.",true);return;}
        StartPage("","");
        var left=PaymentPane("Contacts");
        var search=Field("contactSearch","Find by name or address","",left);
        var list=new StackPanel();left.Children.Add(list);
        Action draw=delegate{
            list.Children.Clear();
            int i=0;
            foreach(var item in contacts.OrderBy(x=>x.Value)){
                var key=item.Key;
                if((item.Value+" "+key).IndexOf(search.Text.Trim(),StringComparison.OrdinalIgnoreCase)<0)continue;
                var use=RowButton("choose"+i,"Pay "+item.Value,Entry("\uE77B",item.Value,Short(key),null),()=>EditPayment(key,amount));
                use.ToolTip="Pay "+key;
                var edit=ButtonFor("rename"+i,"Edit",()=>Contacts(initial,amount,back,key));
                edit.MinHeight=36;edit.Padding=new Thickness(14,5,14,6);edit.Margin=new Thickness(8,0,12,0);edit.VerticalAlignment=VerticalAlignment.Center;
                list.Children.Add(Ruled(Between(use,edit)));i++;
            }
            if(i==0)list.Children.Add(Text(contacts.Count==0?"Save a recipient to use their address next time.":"No matching contacts.",14,Ink));
        };
        search.TextChanged+=delegate{draw();};draw();
        bool editing=selected!="";
        var right=new StackPanel{Margin=new Thickness(0,14,0,0)};
        var title=Heavy(removing?"Remove contact?":editing?"Edit contact":"New contact",26);title.Margin=new Thickness(0,0,0,20);right.Children.Add(title);
        var name=Field("contactName","Name",editing?contacts[selected]:"",right);
        name.MaxLength=28;name.IsReadOnly=removing;
        var addr=Field("contactAddress","BSC Testnet address",editing?selected:initial,right);
        addr.IsReadOnly=editing;addr.TextWrapping=TextWrapping.Wrap;addr.FontFamily=new FontFamily("Consolas");
        Action reset=()=>Contacts(initial,amount,back);
        if(removing){
            right.Children.Add(PaymentActions(ButtonFor("confirmRemove","Remove",()=>{
                if(SaveContact(selected,null))reset();
            },true),ButtonFor("cancelRemove","Cancel",reset)));
        }else{
            var save=ButtonFor("saveContact","Save contact",async()=>{
                var label=name.Text.Trim().Normalize();
                if(!Regex.IsMatch(label,@"\A[\p{L}\p{Nd}][\p{L}\p{Nd} .-]{0,27}\z")){
                    Notice("Use a name of up to 28 letters, digits, spaces, dots or hyphens.",true);return;
                }
                if(contacts.Any(x=>x.Key!=selected && String.Equals(x.Value,label,StringComparison.OrdinalIgnoreCase))){
                    Notice("This name is already in use.",true);return;
                }
                await Call(new{cmd="recipient",address=addr.Text.Trim()},"Checking address",answer=>{
                    string key=((string)answer).ToLowerInvariant();
                    if(key!=selected && contacts.ContainsKey(key)){Notice("Address already saved.",true);return;}
                    if(SaveContact(key,label)){reset();Notice("Contact saved on this PC.");}
                });
            },true);
            right.Children.Add(PaymentActions(save,ButtonFor("back","Back",back)));
            if(editing)right.Children.Add(Small(ButtonFor("removeContact","Remove contact",()=>Contacts(initial,amount,back,selected,true))));
            else right.Children.Add(Text("Check the full address with the recipient before saving. Contacts stay on this PC.",14,Grey));
        }
        TransferPage(Columns(left,right,1.02));
    }
    static bool ValidAmount(string amount,out decimal parsed){
        parsed=0;
        return Regex.IsMatch(amount,@"\A(0|[1-9][0-9]{0,13})(\.[0-9]{1,6})?\z") &&
            Decimal.TryParse(amount,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out parsed) && parsed>0 && parsed<=18446744073709.551615m;
    }
    static bool LocalPng(string file){
        string path=Path.GetFullPath(file);
        if(!Regex.IsMatch(path,@"\A[a-zA-Z]:\\[^:]+\.png\z",RegexOptions.IgnoreCase) ||
           new DriveInfo(Path.GetPathRoot(path)).DriveType!=DriveType.Fixed)return false;
        for(string p=File.Exists(path)?path:Path.GetDirectoryName(path);p!=null;p=Path.GetDirectoryName(p)){
            if((File.GetAttributes(p)&FileAttributes.ReparsePoint)!=0)return false;
        }
        return true;
    }
    async void ChooseQr(){
        var dialog=new OpenFileDialog{Filter="QR image (*.png)|*.png",AddExtension=true,CheckFileExists=true};
        int start=view;
        try{
            if(dialog.ShowDialog(this)!=true || start!=view || ExpireSession())return;
            if(!LocalPng(dialog.FileName))throw new IOException();
            byte[] data;
            using(var f=File.OpenRead(dialog.FileName)){
                if(f.Length>4194304)throw new IOException();
                using(var r=new BinaryReader(f))data=r.ReadBytes((int)f.Length);
            }
            await ImportQr(data);
        }catch{if(view==start)Notice("Use a local PNG up to 4 MB.",true);}
    }
    async Task ImportQr(byte[] data){
        int start=view;
        try{
            if(data.Length>4194304)throw new IOException();
            using(var p=LaunchCore("--read-qr")){
                try{
                    var read=p.StandardOutput.ReadLineAsync();
                    await p.StandardInput.BaseStream.WriteAsync(data,0,data.Length);
                    p.StandardInput.Close();
                    if(await Task.WhenAny(read,Task.Delay(8000))!=read)throw new IOException();
                    var decoded=codec.Deserialize<Obj>(await read);
                    if(start!=view || ExpireSession())return;
                    var to=Str(decoded,"address");
                    if(String.Equals(to,account,StringComparison.OrdinalIgnoreCase))throw new IOException();
                    EditPayment(to,decoded.ContainsKey("units")?Amount(decoded["units"]):"");
                    Notice("QR loaded. Confirm the address and amount with the recipient.");
                }finally{if(!p.HasExited)p.Kill();}
            }
        }catch{if(view==start)Notice("Invalid QR. Use one BSC address or a Blot payment request from someone else.",true);}
        finally{Array.Clear(data,0,data.Length);}
    }
    byte[] QrBytes(Canvas image){
        var bitmap=new RenderTargetBitmap((int)image.Width,(int)image.Height,96,96,PixelFormats.Pbgra32);
        bitmap.Render(image);
        var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(bitmap));
        using(var bytes=new MemoryStream()){png.Save(bytes);return bytes.ToArray();}
    }
    void ExportQr(Canvas image){
        var dialog=new SaveFileDialog{Filter="QR image (*.png)|*.png",AddExtension=true,Title="Save QR as a new PNG",OverwritePrompt=false};
        int start=view;
        try{
            var data=QrBytes(image);
            if(dialog.ShowDialog(this)!=true || start!=view || ExpireSession())return;
            if(!LocalPng(dialog.FileName))throw new IOException();
            using(var f=new FileStream(dialog.FileName,FileMode.CreateNew,FileAccess.Write)){f.Write(data,0,data.Length);}
            Notice("QR saved. Share only with the intended sender.");
        }catch{if(start==view)Notice("Choose a new PNG filename on a local drive.",true);}
    }
}
