using System;
using System.Collections.Generic;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Obj=System.Collections.Generic.Dictionary<string,object>;

// Build check only, never shipped. Draws each page to a PNG with invented data.
// It shows no window, starts no process, and reads no wallet or user profile.
sealed partial class Wallet {
    // Hidden windows never become active. Only the preview build sees this.
    new bool IsActive=true;
    const string SampleSelf="0x91c4b7E02f6A5d3c8810FE49aB27c65D90b1e07b",SamplePeer="0x5d20Aa91C7e4B386f0D25c18E97b64F3021d3a7c";
    const string SampleHash="0x4f1c9a7be20d5563c1f08aa4d2be7719e30c5b86fd41a29e07b3c6d85a1e92f0";
    static List<object> SampleCode(){
        var rows=new List<object>();var random=new Random(7);
        for(int y=0;y<29;y++){
            var line=new char[29];
            for(int x=0;x<29;x++){
                int cx=x<8?3:x>20?25:-1,cy=y<8?3:y>20?25:-1;
                bool finder=cx>=0 && cy>=0 && !(cx==25 && cy==25);
                int ring=finder?Math.Max(Math.Abs(x-cx),Math.Abs(y-cy)):-1;
                line[x]=(finder?ring==3 || ring<2:random.Next(2)==1)?'1':'0';
            }
            rows.Add(new string(line));
        }
        return rows;
    }
    static Obj SampleReview(string kind,string units){
        var r=new Obj{{"sender",SampleSelf},{"to",kind=="fund"||kind=="shield"||kind=="unshield"?SampleSelf:SamplePeer},{"active",true},{"units",units},
            {"cap","225000000000000"},{"estimate","92000000000000"},{"feeEstimate","92000000000000"},{"feeBalance","10000000000000000"},{"contract",false},
            {"expires",DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()+180000}};
        if(kind!="")r["kind"]=kind;
        return r;
    }
    static Obj SampleConversion(string nonce,string kind,bool resume){
        return new Obj{{"nonce",nonce},{"kind",kind},{"pending",false},{"resume",resume},{"paid",false},{"block","151700453"},{"hash",SampleHash},{"requestId",""},{"finishId",""},{"fee","92000000000000"},{"units","25000000"}};
    }
    static Obj SampleReceipt(){
        return new Obj{{"to",SamplePeer},{"hash",SampleHash},{"block","151700453"},{"activated",false},{"fee","92000000000000"},{"actual","4500000"},{"balance","120500000"}};
    }
    T Named<T>(DependencyObject from,string id) where T:FrameworkElement {
        for(int i=0;i<VisualTreeHelper.GetChildrenCount(from);i++){
            var child=VisualTreeHelper.GetChild(from,i);
            var panel=child as T;
            if(panel!=null && System.Windows.Automation.AutomationProperties.GetAutomationId(panel)==id)return panel;
            var found=Named<T>(child,id);if(found!=null)return found;
        }
        return null;
    }
    void Arrange(FrameworkElement root,int width,int height){
        for(int i=0;i<2;i++){
            root.Measure(new Size(width,height));root.Arrange(new Rect(0,0,width,height));root.UpdateLayout();
            Dispatcher.Invoke(DispatcherPriority.Loaded,new Action(delegate{}));
        }
    }
    static int Draw(string folder){
        Directory.CreateDirectory(folder);
        var app=new Application();
        still=true;
        var w=new Wallet();
        var root=(FrameworkElement)w.Content;w.Content=null;
        TextElement.SetFontFamily(root,new FontFamily("Segoe UI"));TextElement.SetForeground(root,ColorOf(Ink));
        w.session.Restart();
        var entries=new List<object>{
            new Obj{{"to",SamplePeer},{"block","151700453"},{"hash",SampleHash}},
            new Obj{{"to","0x7Be1c02D94f3365E8a17D0c6F2b94A5583e0C1d9"},{"block","151640077"},{"hash",SampleHash}}};
        Action open=delegate{w.account=SampleSelf;w.identity=new Obj{{"address",SampleSelf},{"qr",SampleCode()}};w.contacts=new Dictionary<string,string>{{SamplePeer.ToLowerInvariant(),"Mai, coffee stand"}};};
        var pages=new List<KeyValuePair<string,Action>>();
        Action<string,Action> add=(name,show)=>pages.Add(new KeyValuePair<string,Action>(name,show));
        add("01-start",w.Home);
        add("02-guide",w.Guide);
        add("03-open",()=>w.Access("open"));
        add("04-create",()=>w.Access("new"));
        add("05-words",()=>w.Access("words"));
        add("06-home",()=>{open();w.Account();});
        add("07-home-shown",()=>w.Account());
        add("08-send",()=>w.EditPayment(SamplePeer,"4.50"));
        add("09-review",()=>w.Review(SampleReview("","4500000")));
        add("10-receipt",()=>w.Receipt(SampleReceipt(),false));
        add("11-receive",w.Receive);
        add("12-convert",w.Assets);
        add("13-make-private",()=>w.AssetForm("shield"));
        add("33-test-money",()=>w.Review(SampleReview("fund","100000000")));
        add("34-home-new",()=>{open();w.Account();});
        add("14-make-public-review",()=>w.Review(SampleReview("unshield","25000000")));
        add("15-uncertain",w.UncertainPayment);
        add("16-cancel",w.ReleasePage);
        add("17-security",w.Security);
        add("18-privacy",w.PrivacyCenter);
        add("20-activity",w.Activity);
        add("21-activate",w.ActivatePage);
        add("22-fees",w.Gas);
        add("19-contacts",()=>w.Contacts("","",w.Activity));
        var received=new Obj{{"from",SamplePeer},{"to",SampleSelf},{"block","151700453"},{"hash",SampleHash},{"handle",""}};
        add("23-event",()=>w.EventPage(received));
        add("24-receipt-checked",()=>w.Receipt(SampleReceipt(),true));
        add("25-conversions",()=>w.ShowConversions(new Obj{{"rows",new System.Collections.ArrayList{SampleConversion("3","shield",false),SampleConversion("2","unshield",true),SampleConversion("1","usd",false)}}}));
        add("26-converted",()=>w.AssetReceipt(new Obj{{"kind","shield"},{"units","25000000"},{"to",SampleSelf},{"hash",SampleHash},{"block","151700453"},{"fee","92000000000000"}}));
        add("27-working",()=>w.Progress107(1,false));
        add("28-withdraw-credit",()=>w.CreditReview(new Obj{{"sender",SampleSelf},{"deposit","900000000000000"},{"cap","91200000000000"},{"withdrawn","808800000000000"},{"expires",DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()+180000}}));
        add("29-recovery",w.ShowRecoveryWarning);
        add("30-words",()=>{var list=new System.Collections.ArrayList();for(int i=1;i<=24;i++)list.Add("sample"+i);w.ShowWords(list,true);});
        add("31-contact-edit",()=>w.Contacts("","",w.Activity,SamplePeer.ToLowerInvariant()));
        add("32-request",()=>w.ReceivePage(SampleCode(),"12.00"));
        Func<int,bool,Obj> paid=(n,own)=>new Obj{{"block",151700453L-n*61000L},{"index",(long)n},{"hash","0x"+n.ToString("x64")},{"canonical",SampleHash},
            {"from",own?SampleSelf:n==1?SamplePeer:"0x"+(n*7919+0x51a0).ToString("x8")+"8f3365e8a17d0c6f2b94a5583e0c1d9e"},{"to",own?SamplePeer:SampleSelf},{"handle","0x"+(n+160).ToString("x64")}};
        Func<string,string,string,int,Obj> proof=(form,floor,shown,n)=>{
            var some=new System.Collections.ArrayList();for(int i=1;i<=n;i++)some.Add(paid(i,false));
            return new Obj{{"kind","prove"},{"form",form},{"floor",floor},{"shown",shown},{"payments",some},{"cap","225000000000000"},{"fee","42000000000000"},{"hash",SampleHash},{"block","151700453"},{"nonce","4"},{"pending",false},{"resume",false},{"paid",false},
                {"link","https://blot-wallet.pages.dev/proof#AQJkc2FtcGxlb25seXNhbXBsZW9ubHlzYW1wbGVvbmx5"},{"expires",DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()+180000}};
        };
        Action keep=()=>w.ledger=new Ledger{account=SampleSelf,rows=new List<Obj>{paid(1,false),paid(2,false),paid(3,true),paid(4,false),paid(5,false)},windows=new List<BlockWindow>()};
        add("35-proof-one",()=>{keep();w.ProofPage(w.ledger.rows[0]);});
        add("36-proof-least",()=>{keep();w.ProofPage(null,"least",false,"1200");});
        add("37-proof-review",()=>w.ProofReview(proof("total","0","2450500000",3),w.Activity));
        add("38-proof-yes",()=>w.ProofReview(proof("least","1200000000","1",3),w.Activity));
        add("39-proof-link",()=>w.ProofLink(proof("least","1200000000","1",3),""));
        add("40-proof-links",()=>w.ShowProofs(new Obj{{"rows",new System.Collections.ArrayList{proof("least","1200000000","1",3),proof("one","0","4500000",1)}}}));
        int failed=0;
        foreach(var size in new[]{new Size(1200,760),new Size(980,575)})foreach(var item in pages){
            try{
                if(item.Key[0]=='0' && item.Key[1]<'6'){w.account="";w.identity=null;}else open();
                // The last two pages ask the core on opening. Busy keeps them local.
                w.busy=item.Key.StartsWith("21") || item.Key.StartsWith("22") || item.Key.StartsWith("19") || item.Key.StartsWith("31");
                w.ClearStop();
                w.Fit(size.Width);
                item.Value();
                if(w.coverTransfer!=null){
                    foreach(var child in w.page.Children){var cover=child as Grid;if(cover==null || cover.Children.Count!=2)continue;
                        cover.Children[0].Visibility=Visibility.Visible;cover.Children[1].Visibility=Visibility.Collapsed;}
                }
                w.stamp.Text="Sample data, drawn by the build";
                w.Arrange(root,(int)size.Width,(int)size.Height);
                var recent=w.Named<StackPanel>(root,"recent");
                if(recent!=null)w.ShowActivity(recent,3,item.Key=="34-home-new"?new List<object>():entries);
                if(item.Key=="07-home-shown"){
                    w.revealBalance(new Obj{{"balance","120500000"}});
                }
                if(item.Key=="11-receive"){
                    // The saved picture must keep its own size, whatever the page shows.
                    var code=w.Named<Canvas>(root,"qr");
                    var saved=BitmapFrame.Create(new MemoryStream(w.QrBytes(code)));var dot=new byte[4];
                    saved.CopyPixels(new Int32Rect(26,26,1,1),dot,4,0);
                    if(saved.PixelWidth!=(int)code.Width || dot[0]!=0)throw new Exception("Saved QR is wrong");
                }
                w.Arrange(root,(int)size.Width,(int)size.Height);
                w.busy=false;
                var shot=new RenderTargetBitmap((int)size.Width,(int)size.Height,96,96,PixelFormats.Pbgra32);
                var back=new DrawingVisual();
                using(var dc=back.RenderOpen())dc.DrawRectangle(ColorOf(Mist),null,new Rect(size));
                shot.Render(back);shot.Render(root);
                var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(shot));
                using(var file=File.Create(Path.Combine(folder,item.Key+(size.Width<1000?"-small":"")+".png")))png.Save(file);
                Console.WriteLine("drew "+item.Key+" "+size.Width+(w.scroll.ScrollableHeight>0?" scrolls "+(int)w.scroll.ScrollableHeight:""));
            }catch(Exception e){failed++;Console.WriteLine("FAILED "+item.Key+": "+e);}
        }
        return failed==0?0:1;
    }
    internal static int Preview(string folder){return Draw(folder);}
}
static class PreviewProgram {
    [STAThread] static int Main(string[] args){
        if(args.Length!=1)return 2;
        return Wallet.Preview(args[0]);
    }
}
