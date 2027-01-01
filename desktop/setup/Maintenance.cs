using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Linq;
using System.Diagnostics;
using System.Drawing;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly:AssemblyTitle("Blot Setup")]
[assembly:AssemblyVersion("0.18.1.0")]

public static class Maintenance {
    const string Title="Blot";
    const string App="Blot.exe";
    static string Digest(Stream source){
        using(var hash=SHA256.Create())
            return BitConverter.ToString(hash.ComputeHash(source)).Replace("-","").ToLowerInvariant();
    }
    // Check each component, including dangling junctions. Do not follow links.
    static void Local(string path){
        if(!Path.IsPathRooted(path) || path.StartsWith(@"\\") ||
           new DriveInfo(Path.GetPathRoot(path)).DriveType!=DriveType.Fixed)
            throw new IOException("Use a local fixed drive.");
        var parent=Path.GetDirectoryName(path);
        if(parent!=null)Local(parent);
        try{
            if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)
                throw new IOException("Linked folders and files are not supported.");
        }catch(FileNotFoundException){}catch(DirectoryNotFoundException){}
    }
    static bool Same(string path,ZipArchiveEntry entry){
        if(!File.Exists(path) || new FileInfo(path).Length!=entry.Length)return false;
        using(var actual=File.OpenRead(path))
        using(var expected=entry.Open())return Digest(actual)==Digest(expected);
    }
    static void CheckTree(string folder,HashSet<string> files){
        if(!Directory.Exists(folder))return;
        foreach(var path in Directory.EnumerateFileSystemEntries(folder)){
            Local(path);
            if(Directory.Exists(path))CheckTree(path,files);
            else if(!files.Contains(path))throw new IOException("Extra files found. Keep personal files outside the app folder.");
        }
    }
    static void Shortcut(string dir,string menu,string action){
        string link=Path.Combine(menu,Title+".lnk"),exe=Path.Combine(dir,App);
        Local(link);
        if(!File.Exists(link) && action=="remove")return;
        if(action=="install")Directory.CreateDirectory(menu);
        if(!File.Exists(link) && action=="verify")throw new IOException("The shortcut is missing. Choose Repair.");
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic item=shell.CreateShortcut(link);
        bool mine=false;
        if(File.Exists(link)){
            string target=item.TargetPath,start=item.WorkingDirectory;
            mine=String.Equals(target,exe,StringComparison.OrdinalIgnoreCase) && String.Equals(start,dir,StringComparison.OrdinalIgnoreCase);
            // Another version of Blot, installed next to this one.
            bool sibling=!mine && !String.IsNullOrEmpty(target) && Path.GetFileName(target)==App &&
                String.Equals(Path.GetDirectoryName(target),start,StringComparison.OrdinalIgnoreCase) &&
                String.Equals(Path.GetDirectoryName(start),Path.GetDirectoryName(dir),StringComparison.OrdinalIgnoreCase);
            if(!mine && !sibling || !String.IsNullOrEmpty(item.Arguments))
                throw new IOException("An unrelated shortcut already uses this name.");
            if(sibling && action=="verify")throw new IOException("The shortcut opens another version. Choose Repair.");
            if(mine && action=="remove")File.Delete(link);
        }
        if(!mine && action=="install"){
            item.TargetPath=exe;item.WorkingDirectory=dir;item.IconLocation=exe+",0";item.Save();
        }
    }
    public static void Apply(string dir,string menu,string action){
        if(action!="install" && action!="verify" && action!="remove")throw new ArgumentException();
        dir=Path.GetFullPath(dir);menu=Path.GetFullPath(menu);
        Local(dir);Local(menu);
        if(action!="verify"){
            foreach(var p in Process.GetProcessesByName("Blot").Concat(Process.GetProcessesByName("Quantum Wallet"))){
                using(p)if(!p.HasExited)throw new IOException("Close the wallet before continuing.");
            }
        }
        using(var raw=Assembly.GetExecutingAssembly().GetManifestResourceStream("wallet.zip")){
            if(Digest(raw)!="ZIP_DIGEST")throw new IOException("Damaged installer.");
            raw.Position=0;
            using(var zip=new ZipArchive(raw,ZipArchiveMode.Read)){
                var files=new Dictionary<string,ZipArchiveEntry>(StringComparer.OrdinalIgnoreCase);
                var dirs=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach(var entry in zip.Entries){
                    string file=Path.GetFullPath(Path.Combine(dir,entry.FullName));
                    if(!file.StartsWith(dir+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                        throw new IOException("Invalid package path.");
                    Local(file);
                    files.Add(file,entry);
                    for(string d=Path.GetDirectoryName(file);d.Length>=dir.Length;d=Path.GetDirectoryName(d))dirs.Add(d);
                }
                if(!files.ContainsKey(Path.Combine(dir,App)) || files.Count!=FILE_COUNT)throw new IOException("Incomplete package.");
                if(action=="remove"){
                    Shortcut(dir,menu,action);
                    foreach(var pair in files)if(Same(pair.Key,pair.Value))File.Delete(pair.Key);
                    foreach(string d in dirs.OrderByDescending(x=>x.Length))
                        if(Directory.Exists(d) && !Directory.EnumerateFileSystemEntries(d).Any())Directory.Delete(d);
                    return;
                }
                CheckTree(dir,new HashSet<string>(files.Keys,StringComparer.OrdinalIgnoreCase));
                string saved=dir+".saved-"+Guid.NewGuid().ToString("N");
                foreach(var pair in files){
                    string file=pair.Key;
                    if(Same(file,pair.Value))continue;
                    if(action=="verify")throw new IOException("Missing or changed file. Choose Repair.");
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    string temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
                    using(var input=pair.Value.Open()){
                        var output=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None);
                        try{
                            using(output)input.CopyTo(output);
                            if(!Same(temp,pair.Value))throw new IOException("Write verification failed.");
                            if(File.Exists(file)){
                                string previous=Path.Combine(saved,pair.Value.FullName);
                                Local(previous);
                                Directory.CreateDirectory(Path.GetDirectoryName(previous));
                                File.Replace(temp,file,previous);
                            }else File.Move(temp,file);
                        }finally{if(File.Exists(temp))File.Delete(temp);}
                    }
                }
                Shortcut(dir,menu,action);
            }
        }
        if(action=="install")Apply(dir,menu,"verify");
    }

    static Button ActionButton(string text,int left,int width,bool primary){
        var b=new Button{Text=text,Left=left,Top=263,Width=width,Height=48,
            FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand,BackColor=primary?Strong:Quiet,
            ForeColor=primary?Color.White:Ink,Font=new Font("Segoe UI",10,FontStyle.Bold)};
        b.FlatAppearance.BorderSize=0;
        b.FlatAppearance.MouseOverBackColor=primary?Color.FromArgb(56,54,48):Hush;
        b.FlatAppearance.MouseDownBackColor=b.FlatAppearance.MouseOverBackColor;
        return b;
    }
    static readonly Color Hush=Color.FromArgb(255,221,0),Ink=Color.FromArgb(17,17,17),Strong=Color.FromArgb(17,17,17),Quiet=Color.FromArgb(239,236,225);
    public static Form Window(string dir,string menu){
        var form=new Form{Text=Title+" Setup",ClientSize=new Size(596,348),
            BackColor=Color.FromArgb(250,249,244),ForeColor=Ink,StartPosition=FormStartPosition.CenterScreen,
            FormBorderStyle=FormBorderStyle.FixedDialog,MaximizeBox=false,AutoScaleMode=AutoScaleMode.Dpi,
            Icon=Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location)};
        var badge=new Label{Text="  Version 0.18.1 for Windows  ",AutoSize=true,Left=32,Top=30,
            Padding=new Padding(0,5,0,5),Font=new Font("Segoe UI",10,FontStyle.Regular),BackColor=Hush,ForeColor=Ink};
        var heading=new Label{Text="Blot",AutoSize=true,Left=26,Top=66,Font=new Font("Segoe UI",28,FontStyle.Bold)};
        var info=new Label{Left=33,Top=131,Width=526,Height=62,Font=new Font("Segoe UI",11),
            Text="For test tokens only. Setup adds a Start menu shortcut for this Windows user. Your wallet files, backups and history stay where they are."};
        var status=new Label{Left=33,Top=196,Width=526,Height=58,Font=new Font("Segoe UI",10,FontStyle.Bold),ForeColor=Ink};
        var primary=ActionButton("Install",32,207,true);
        var verify=ActionButton("Verify files",253,151,false);
        var remove=ActionButton("Remove",418,146,false);
        form.Controls.AddRange(new Control[]{badge,heading,info,status,primary,verify,remove});
        bool working=false,ready=false;
        Action refresh=delegate{
            bool exists=Directory.Exists(dir);
            verify.Visible=remove.Visible=!working && exists;
            primary.Visible=!working;
            primary.Width=exists?207:532;
            primary.Text=ready?"Open wallet":exists?"Repair":"Install";
        };
        form.FormClosing+=delegate(object sender,FormClosingEventArgs e){e.Cancel=working;};
        Func<string,Task> run=async action=>{
            if(working)return;
            working=true;ready=false;refresh();
            status.Text=action=="remove"?"Removing verified app files...":"Checking the package and local files...";
            try{
                await Task.Run(()=>Apply(dir,menu,action=="open"?"verify":action));
                ready=action!="remove";
                status.Text=ready?"Files verified. Use test tokens only.":Directory.Exists(dir)?
                    "App removed. Changed or extra files were kept.":"App removed. Your wallet data is unchanged.";
                if(action=="open"){
                    Process.Start(new ProcessStartInfo(Path.Combine(dir,App)){WorkingDirectory=dir,UseShellExecute=false});
                    working=false;form.Close();
                }
            }catch(Exception e){
                ready=false;
                status.Text=e is IOException?e.Message:"Could not finish. Close the wallet and check folder access.";
            }finally{working=false;if(!form.IsDisposed)refresh();}
        };
        primary.Click+=async delegate{
            if(ready){await run("open");return;}
            if(Directory.Exists(dir) && MessageBox.Show(form,"Repair missing or changed app files? Changed copies will be kept in a separate folder.",Title,MessageBoxButtons.OKCancel,MessageBoxIcon.Question)!=DialogResult.OK)return;
            await run("install");
        };
        verify.Click+=async delegate{await run("verify");};
        remove.Click+=async delegate{
            if(MessageBox.Show(form,"Remove this version and its shortcut? Wallets, backups, legacy data and history will stay on this PC.",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes)
                await run("remove");
        };
        status.Text=Directory.Exists(dir)?"Already installed? Verify files to open your wallet.":"Requires .NET Framework 4.8. This installer is unsigned.";
        refresh();return form;
    }
    [STAThread] public static int Main(string[] args){
        if(args.Length!=0)return 2;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        string home=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string menu=Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        if(String.IsNullOrEmpty(home)||String.IsNullOrEmpty(menu))return 1;
        using(var gate=new System.Threading.Mutex(false,@"Local\QuantumWalletSetup071")){
            try{if(!gate.WaitOne(0))return 1;}catch(System.Threading.AbandonedMutexException){}
            try{
                Application.Run(Window(Path.Combine(home,"Programs","Blot","0.18.1.0"),menu));
            }finally{gate.ReleaseMutex();}
        }
        return 0;
    }
}
