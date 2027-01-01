using System;
using System.Collections;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;

sealed partial class Wallet {
    // Draw the words without placing their text on the clipboard or in an
    // automation peer. This is a display precaution, not memory isolation.
    sealed class WordSheet:FrameworkElement {
        readonly string[] words=new string[24];
        public WordSheet(IList values){
            Height=228;Focusable=false;
            for(int i=0;i<24;i++)words[i]=(string)values[i];
        }
        public void Clear(){Array.Clear(words,0,words.Length);InvalidateVisual();}
        protected override void OnRender(DrawingContext dc){
            base.OnRender(dc);
            if(words[0]==null)return;
            var font=new Typeface("Consolas");
            for(int i=0;i<24;i++){
                var x=(i%3)*ActualWidth/3;var y=(i/3)*28;
                var number=new FormattedText((i+1).ToString("00"),CultureInfo.InvariantCulture,
                    FlowDirection.LeftToRight,font,14,ColorOf(Ink),VisualTreeHelper.GetDpi(this).PixelsPerDip);
                var word=new FormattedText(words[i],CultureInfo.InvariantCulture,
                    FlowDirection.LeftToRight,font,18,ColorOf(Ink),VisualTreeHelper.GetDpi(this).PixelsPerDip);
                dc.DrawText(number,new Point(x+8,y+6));dc.DrawText(word,new Point(x+40,y+3));
            }
        }
    }
    [DllImport("user32.dll")] static extern bool SetWindowDisplayAffinity(IntPtr window,uint affinity);
    [DllImport("dwmapi.dll")] static extern int DwmFlush();
    WordSheet sheet;
    int cover;
    void ClearWords(){
        if(sheet==null)return;
        sheet.Clear();sheet=null;Uncover();
    }
    // Windows leaves this window out of recordings only from the next time it draws
    // the desktop. So the words wait for that, and the window comes back to recordings
    // only after they are gone from the screen.
    static async Task Drawn(){
        await Task.Run(()=>{for(int i=0;i<4;i++)DwmFlush();});
        await Task.Delay(120);
    }
    async Task<bool> Cover(){
        cover++;
        var handle=new WindowInteropHelper(this).Handle;
        // Windows before version 2004 cannot remove the window, but can show it black.
        bool hidden=SetWindowDisplayAffinity(handle,0x11)||SetWindowDisplayAffinity(handle,1);
        await Drawn();
        return hidden;
    }
    async void Uncover(){
        int at=++cover;
        await Dispatcher.InvokeAsync(()=>{},DispatcherPriority.ContextIdle);
        await Drawn();
        var handle=new WindowInteropHelper(this).Handle;
        if(at==cover && handle!=IntPtr.Zero)SetWindowDisplayAffinity(handle,0);
    }
    void ShowRecoveryWarning(){
        Go("security");StartPage("","");
        var info=PaymentPane("Recovery words");
                var warning=Text("Anyone with these words can control your wallet without the password. Write them down in order and keep them offline.",15,Ink);
        warning.Margin=new Thickness(0,14,0,10);info.Children.Add(warning);
        info.Children.Add(Text("Use them only in Blot. Your words recover this wallet and its fee credit. Activity stays on this PC. Never share, photograph or paste the words into a website.",14,Ink));
        var form=new StackPanel{Margin=new Thickness(0,64,0,0)};
        form.Children.Add(Text("Find a private place. The words hide after 60 seconds or when you switch apps.",14,Ink));
        var pw=Password("recoveryPassword","Wallet password",form);
        var reveal=ButtonFor("revealWords","Show 24 words",async()=>{
            if(!IsActive || busy || ExpireSession())return;
            if(!HasPassword(pw)){Notice("Enter your wallet password.",true);pw.Focus();return;}
            int at=privacyEpoch;
            string password=pw.Password;pw.Clear();
            page.IsEnabled=false;
            bool hidden=await Cover();
            page.IsEnabled=true;
            if(!MayReveal(at)){password=null;Uncover();return;}
            await Call(new{cmd="recovery_words",currentPassword=password},"Checking wallet password",result=>{
                var values=(IList)result;
                try{
                    if(values.Count!=24 || !MayReveal(at)){Notice("Words stayed hidden. Try again when ready.");return;}
                    ShowWords(values,hidden);
                }finally{for(int i=0;i<values.Count;i++)values[i]=null;}
            });
            if(sheet==null)Uncover();
        },true);
        form.Children.Add(PaymentActions(reveal,ButtonFor("back","Cancel",Security)));
        Add(Columns(info,form));pw.Focus();
    }
    void ShowWords(IList words,bool hidden){
        StartPage("","");
        var timer=PrivacyTimer();timer.Visibility=Visibility.Visible;
        var bar=Between(Heavy("Write these down in order",32),timer);
        bar.Margin=new Thickness(0,0,0,6);Add(bar);
        sheet=new WordSheet(words);NameControl(sheet,"wordSheet");
        Add(Tile(sheet,Paper,5));
        var note=Label(hidden?"Never share these words.":"Screen capture protection unavailable.",14,Ink);
        var hide=ButtonFor("hideWords","Hide words",Conceal,true);
        hide.Margin=new Thickness(10,8,4,0);hide.MinHeight=36;hide.Padding=new Thickness(10,5,10,5);
        Add(Between(note,hide));
        var age=Stopwatch.StartNew();int stamp=privacyEpoch;
        mask=Security;
        expiryTick=delegate{
            var left=(int)Math.Ceiling(60-age.Elapsed.TotalSeconds);
            if(left<=0 || !MayReveal(stamp)){Conceal();return;}
            timer.Text="Hides in "+left+" s";
        };
        expiryTick();
    }
}
