using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Controls;
using System.Windows.Automation;
using System.Windows.Input;
using System.Windows.Threading;
using Microsoft.Win32;
using Obj=System.Collections.Generic.Dictionary<string,object>;

sealed partial class Wallet {
 // Colour carries meaning. Yellow (Hush) marks what stays between the two
 // parties, grey (Loud) what everyone can see, black the one main step.
 const string Ink="#111111", Hush="#FFDD00", Loud="#E8E5DA", Paper="#FFFFFF", Mist="#FAF9F4", Action1="#111111", Alarm="#9E1C1C";
 const string Gold=Hush, OnGold=Ink, Navy=Ink, Grey="#55524A", Light=Paper, Edge="#8A8678";
 const string Muted="••••••";
 static readonly FontFamily Display=LoadDisplay();
 static FontFamily LoadDisplay(){
    var folder=System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"fonts");
    if(!System.IO.Directory.Exists(folder))return new FontFamily("Segoe UI");
    return new FontFamily(new Uri(folder+"\\"),"./#TeX Gyre Adventor, Segoe UI");
 }
 readonly ScrollViewer scroll = new ScrollViewer{VerticalScrollBarVisibility=ScrollBarVisibility.Auto,HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled};
 readonly Border side=new Border{Background=ColorOf(Hush)};
 DockPanel frame;
 double pad=44,span=1200;
 bool narrow;
 const double Rise=30;
 readonly Border bar=new Border{Height=4,Background=ColorOf(Hush),ClipToBounds=true,CornerRadius=new CornerRadius(2)};
 readonly Border statusFrame=new Border{Margin=new Thickness(0,6,0,4)};
 readonly StackPanel foot=new StackPanel();
 
 string tab="";
 Action expiryTick, mask;
 int privacyEpoch;
 readonly List<TextBlock> privateFields=new List<TextBlock>();
 readonly List<PasswordBox> passwords=new List<PasswordBox>();
 TextBox addressCheck;
 CheckBox paymentApproval;
 static bool HasPassword(PasswordBox entry){
    using(var copy=entry.SecurePassword)return copy.Length>0;
 }
 bool ClearCredentials(){
    bool changed=paymentApproval!=null && paymentApproval.IsChecked==true;
    if(paymentApproval!=null)paymentApproval.IsChecked=false;
    if(addressCheck!=null)addressCheck.Clear();
    foreach(var entry in passwords){
        if(!HasPassword(entry))continue;
        entry.Clear();changed=true;
    }
    return changed;
 }
 bool MayReveal(int requestedAt){
    return requestedAt==privacyEpoch && IsActive && WindowState!=WindowState.Minimized &&
        account!="" && session.Elapsed.TotalSeconds<300;
 }
 TextBlock PrivacyTimer(){
    var timer=Mono("",13);NameControl(timer,"privacyTimer");
    timer.Margin=new Thickness(8,0,0,0);timer.Visibility=Visibility.Hidden;
    return timer;
 }
 void ShowTemporarily(TextBlock timer,Action hide){
    var age=Stopwatch.StartNew();
    mask=delegate{timer.Visibility=Visibility.Hidden;timer.Text="";hide();};
    timer.Visibility=Visibility.Visible;
    expiryTick=delegate{
        int left=(int)Math.Ceiling(30-age.Elapsed.TotalSeconds);
        if(left<=0 || !MayReveal(privacyEpoch)){Conceal();return;}
        timer.Text="Hides in 0:"+left.ToString("00");
    };
    expiryTick();
 }
 void Conceal(){
    if(mask==null)return;
    var hide=mask;mask=null;expiryTick=null;hide();
 }
 void LeaveWindow(){
    privacyEpoch++;ForgetBalance();
    if(ClearCredentials() && !busy)Notice("For privacy, enter your password again after switching windows.");
    if(coverTransfer!=null)coverTransfer();
    Conceal();
 }
 bool ExpireSession(){
    if(account=="" || session.Elapsed.TotalSeconds<300)return false;
    Lock();Notice("Wallet locked after five minutes. Open your wallet to continue.");return true;
 }
 int view;
 static TextBlock Symbol(string code,double size,string color){
    var t=Text(code,size,color);t.FontFamily=new FontFamily("Segoe MDL2 Assets");t.TextWrapping=TextWrapping.NoWrap;
    t.VerticalAlignment=VerticalAlignment.Center;t.Margin=new Thickness(0);return t;
 }
 static TextBlock Label(string value,double size,string color,bool bold=true){
    var t=Text(value,size,color,bold);t.Margin=new Thickness(0);t.VerticalAlignment=VerticalAlignment.Center;return t;
 }
 static TextBlock Mono(string value,double size=12,string color=Ink){
    // Fixed-width type only where people compare characters one by one.
    var t=Label(value,size,color,true);
    if(value.StartsWith("0x",StringComparison.Ordinal))t.FontFamily=new FontFamily("Consolas");
    return t;
 }
 static TextBlock Heavy(string value,double size,string color=Ink){
    var t=Label(value,size,color);t.FontFamily=Display;t.FontWeight=FontWeights.Bold;return t;
 }
 static StackPanel Line(){return new StackPanel{Orientation=Orientation.Horizontal,VerticalAlignment=VerticalAlignment.Center};}
 static DockPanel Between(UIElement left,UIElement right){
    var dock=new DockPanel();DockPanel.SetDock(right,Dock.Right);dock.Children.Add(right);dock.Children.Add(left);return dock;
 }
 static Border Tile(UIElement child,string color,double padding=16,double stroke=2){
    return new Border{Child=child,Background=ColorOf(color),Padding=new Thickness(padding),CornerRadius=new CornerRadius(6)};
 }
 static Grid Printed(UIElement front,int depth=4){
    var grid=new Grid();
    grid.Children.Add(front);return grid;
 }
 static Grid Badge(string value,bool open=false){
    var badge=Tile(Label(value,13,Ink,false),open?Loud:Hush,0);badge.Padding=new Thickness(10,4,10,5);
    var tag=Printed(badge,3);tag.HorizontalAlignment=HorizontalAlignment.Left;tag.Margin=new Thickness(0,0,0,10);return tag;
 }
 static void FloatIn(UIElement item){
    if(!Motion)return;
    var translate=new TranslateTransform();item.RenderTransform=translate;
    var offset=new DoubleAnimation(11,0,TimeSpan.FromMilliseconds(240)){EasingFunction=new CubicEase{EasingMode=EasingMode.EaseOut},FillBehavior=FillBehavior.Stop};
    translate.BeginAnimation(TranslateTransform.YProperty,offset);
 }
 static Grid Columns(UIElement left,UIElement right,double ratio=1.12){
    var grid=new Grid{VerticalAlignment=VerticalAlignment.Top};
    grid.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(ratio,GridUnitType.Star)});
    grid.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(1,GridUnitType.Star)});
    var l=new Border{Child=left,Margin=new Thickness(0,0,20,0),VerticalAlignment=VerticalAlignment.Top};
    var r=new Border{Child=right,Margin=new Thickness(20,0,6,0),VerticalAlignment=VerticalAlignment.Top};
    Grid.SetColumn(r,1);grid.Children.Add(l);grid.Children.Add(r);return grid;
 }
 static readonly Dictionary<string,string> glyph = new Dictionary<string,string>{
    {"new","\uE710"},{"open","\uE8DA"},{"restore","\uE72C"},{"send","\uE74A"},{"receive","\uE74B"},
    {"balance","\uE7B3"},{"copy","\uE8C8"},{"copyHash","\uE8C8"},{"gas","\uE945"},
    {"prime","\uE968"},{"lock","\uE72E"},{"security","\uEA18"},{"activity","\uE823"},{"wallet","\uE8C7"},
    {"review","\uE72A"},{"unlock","\uE785"},{"backup","\uE896"},{"check","\uE73E"},{"status","\uE9D9"},
    {"wallet_","\uE80F"},{"sendTab","\uE74A"},{"receiveTab","\uE74B"},{"convertTab","\uE8AB"},{"recover","\uE72C"},{"browse","\uE838"},{"back","\uE72B"},{"submit","\uE73E"},{"verify","\uE7B3"}
 };
 Button ButtonFor(string id,string text,Action action,bool main=false){
    var b=new Button{MinHeight=45,FontSize=14,FontWeight=FontWeights.Bold,Cursor=Cursors.Hand,
       Padding=new Thickness(18,10,18,10),Margin=new Thickness(0,0,4,12),BorderThickness=new Thickness(0),
       Foreground=ColorOf(main?Paper:Ink),Background=ColorOf(main?Action1:Paper)};
    NameControl(b,id);AutomationProperties.SetName(b,text);
    var row=Line();
    var label=Label(text,14,Ink);label.FontWeight=FontWeights.Bold;
    label.SetBinding(TextBlock.ForegroundProperty,new System.Windows.Data.Binding("Foreground"){Source=b});
    row.Children.Add(label);
    if(id=="hide"){
        var icon=new System.Windows.Shapes.Path{Width=16,Height=16,Margin=new Thickness(10,0,0,0),
            VerticalAlignment=VerticalAlignment.Center,StrokeThickness=1.5,StrokeLineJoin=PenLineJoin.Round,
            Data=Geometry.Parse("M1,8 Q8,-1 15,8 Q8,17 1,8 Z M2,2 L14,14")};
        icon.SetBinding(System.Windows.Shapes.Shape.StrokeProperty,new System.Windows.Data.Binding("Foreground"){Source=b});
        row.Children.Add(icon);
    }else if(glyph.ContainsKey(id)){
        var ico=Symbol(glyph[id],15,Ink);ico.Margin=new Thickness(11,0,0,0);
        ico.SetBinding(TextBlock.ForegroundProperty,new System.Windows.Data.Binding("Foreground"){Source=b});
        row.Children.Add(ico);
    }
    b.Content=row;
    var shape=new FrameworkElementFactory(typeof(Border),"Face");
    shape.SetValue(Border.CornerRadiusProperty,new CornerRadius(24));
    shape.SetValue(Border.BorderThicknessProperty,new Thickness(1.5));shape.SetValue(Border.BorderBrushProperty,ColorOf(Ink));
    shape.SetValue(Border.BackgroundProperty,new TemplateBindingExtension(Control.BackgroundProperty));
    shape.SetValue(Border.PaddingProperty,new TemplateBindingExtension(Control.PaddingProperty));
    var content=new FrameworkElementFactory(typeof(ContentPresenter));
    content.SetValue(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Center);
    content.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Center);
    shape.AppendChild(content);
    var template=new ControlTemplate(typeof(Button)){VisualTree=shape};
    var press=new Trigger{Property=Button.IsPressedProperty,Value=true};
    press.Setters.Add(new Setter(UIElement.OpacityProperty,0.78,"Face"));
    template.Triggers.Add(press);b.Template=template;
    Action appearance=delegate{
        // The chosen filter is switched off by itself. A busy page switches every button off.
        bool selected=id.StartsWith("filter",StringComparison.Ordinal) && Equals(b.ReadLocalValue(UIElement.IsEnabledProperty),false);
        bool muted=id=="submit" && !b.IsEnabled;
        bool hover=b.IsEnabled && b.IsMouseOver;
        bool strong=main && !muted;
        b.Background=ColorOf(selected?Ink:strong?(hover?"#383630":Action1):hover?Hush:muted?Loud:Paper);
        b.Foreground=ColorOf(selected || strong?Paper:Ink);
        b.Cursor=b.IsEnabled?Cursors.Hand:muted || selected?Cursors.Arrow:Cursors.Wait;
    };
    appearance();
    b.MouseEnter+=delegate{appearance();};b.MouseLeave+=delegate{appearance();};b.IsEnabledChanged+=delegate{appearance();};
    b.Click+=delegate{try{action();}catch(Exception){Notice("This action could not be completed.",true);}};
    return b;
 }
 void Pair(Button a, Button b){
    var row=new System.Windows.Controls.Primitives.UniformGrid{Columns=2};
    a.Margin=new Thickness(0,0,7,12);b.Margin=new Thickness(7,0,0,12);
    row.Children.Add(a);row.Children.Add(b);Add(row);
 }
 // Fees, contacts and recovery live under Settings, so the bar stays short.
 static string Shelf(string id){return id=="gas" || id=="privacy"?"security":id;}
 void Nav(string id,string caption,Action action){
    bool here=id==Shelf(tab);
    var word=Label(caption,16,Ink,here);
    var button=new Button{Content=word,Cursor=Cursors.Hand,Background=ColorOf(here?Ink:Hush),Padding=new Thickness(2,0,2,0),Margin=new Thickness(0,0,26,0)};
    var shape=new FrameworkElementFactory(typeof(Border));
    shape.SetValue(Border.BorderBrushProperty,new TemplateBindingExtension(Control.BackgroundProperty));
    shape.SetValue(Border.BorderThicknessProperty,new Thickness(0,5,0,5));
    shape.SetValue(Border.BackgroundProperty,ColorOf(Hush));
    shape.SetValue(Border.PaddingProperty,new TemplateBindingExtension(Control.PaddingProperty));
    var content=new FrameworkElementFactory(typeof(ContentPresenter));content.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Center);shape.AppendChild(content);
    button.Template=new ControlTemplate(typeof(Button)){VisualTree=shape};
    NameControl(button,id);AutomationProperties.SetName(button,caption);button.Click+=delegate{action();};
    button.MouseEnter+=delegate{if(!here)word.TextDecorations=TextDecorations.Underline;};
    button.MouseLeave+=delegate{word.TextDecorations=null;};
    rail.Children.Add(button);
 }
 void Rail(){
    rail.Children.Clear();
    var old=side.Child as DockPanel;
    if(old!=null)old.Children.Clear();
    var top=new DockPanel{Height=70,LastChildFill=false,Margin=new Thickness(pad,0,pad,0)};
    var home=new Border{Child=Brand(),Margin=new Thickness(0,0,38,0)};DockPanel.SetDock(home,Dock.Left);top.Children.Add(home);
    rail.Orientation=Orientation.Horizontal;DockPanel.SetDock(rail,Dock.Left);top.Children.Add(rail);
    Button edge;
    if(account==""){
        edge=ButtonFor("help","How it works",Guide);
    }else{
        Nav("wallet","Home",Account);Nav("sendTab","Send",Compose);Nav("receiveTab","Receive",Receive);Nav("convertTab","Convert",Assets);
        Nav("activity","Activity",Activity);Nav("security","Settings",Security);
        edge=lockButton=ButtonFor("lock","Lock",Lock);lockButton.ToolTip="Lock wallet (Ctrl + L)";
    }
    edge.Margin=new Thickness(16,0,0,0);edge.MinHeight=38;edge.Padding=new Thickness(16,6,16,7);edge.VerticalAlignment=VerticalAlignment.Center;
    DockPanel.SetDock(edge,Dock.Right);top.Children.Add(edge);
    var chain=Label("BSC Testnet",14,Ink,false);DockPanel.SetDock(chain,Dock.Right);top.Children.Add(chain);
    side.Child=top;
 }
 // Single-column pages start at the same left edge as every other page.
 void Margins(){page.Margin=new Thickness(pad,Rise,narrow?Math.Max(pad,span-pad-680):pad,16);}
 // Keeps lines readable on wide screens while colour still reaches both edges.
 void Fit(double width){
    span=width;pad=width<925?24:Math.Max(44,(width-1230)/2);
    var top=side.Child as FrameworkElement;if(top!=null)top.Margin=new Thickness(pad,0,pad,0);
    foot.Margin=new Thickness(pad,0,pad,18);
    Margins();
    foreach(var child in page.Children){
        var stage=child as Border;
        if(stage!=null && stage.Margin.Left<0){stage.Margin=new Thickness(-pad,-Rise,-pad,26);stage.Padding=new Thickness(pad,20,pad,stage.Padding.Bottom);}
    }
 }
 [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
 static extern int DwmSetWindowAttribute(IntPtr handle,int attribute,ref int value,int length);
 protected override void OnSourceInitialized(EventArgs e){
    base.OnSourceInitialized(e);
    if(SystemParameters.HighContrast)return;
    int dark=0;
    DwmSetWindowAttribute(new System.Windows.Interop.WindowInteropHelper(this).Handle,20,ref dark,sizeof(int));
 }
 public Wallet(){
    Title="Blot";Width=1200;Height=760;
    MinWidth=Math.Min(980,SystemParameters.WorkArea.Width);MinHeight=Math.Min(575,SystemParameters.WorkArea.Height);
    MaxHeight=SystemParameters.WorkArea.Height;MaxWidth=SystemParameters.WorkArea.Width;
    WindowStartupLocation=WindowStartupLocation.CenterScreen;
    FontFamily=new FontFamily("Segoe UI");Background=ColorOf(Mist);Foreground=ColorOf(Ink);
    TextOptions.SetTextFormattingMode(this,TextFormattingMode.Display);
    UseLayoutRounding=true;
    var body=new DockPanel();
    status.TextWrapping=TextWrapping.Wrap;status.FontSize=14;status.FontWeight=FontWeights.SemiBold;
    statusFrame.Child=status;statusFrame.Padding=new Thickness(14,9,14,10);statusFrame.CornerRadius=new CornerRadius(6);statusFrame.Visibility=Visibility.Collapsed;
    stamp.FontSize=13;stamp.Foreground=ColorOf(Grey);stamp.TextWrapping=TextWrapping.Wrap;
    NameControl(status,"notice");NameControl(stamp,"route");
    var runner=new Border{Width=92,Background=ColorOf(Action1),HorizontalAlignment=HorizontalAlignment.Left};
    var sweep=new TranslateTransform();runner.RenderTransform=sweep;bar.Child=runner;
    bar.IsVisibleChanged+=delegate{
        if(!bar.IsVisible || !Motion){sweep.BeginAnimation(TranslateTransform.XProperty,null);return;}
        sweep.BeginAnimation(TranslateTransform.XProperty,new DoubleAnimation(0,Math.Max(0,foot.ActualWidth-92),TimeSpan.FromSeconds(1.25)){
            AutoReverse=true,RepeatBehavior=RepeatBehavior.Forever,EasingFunction=new SineEase{EasingMode=EasingMode.EaseInOut}});
    };
    foot.Children.Add(bar);foot.Children.Add(statusFrame);stamp.Margin=new Thickness(0,9,0,0);
    var sign=Label("Blot 0.18.4",13,Grey,false);sign.Margin=stamp.Margin;
    foot.Children.Add(Between(stamp,sign));DockPanel.SetDock(foot,Dock.Bottom);body.Children.Add(foot);
    scroll.Content=page;body.Children.Add(scroll);
    frame=new DockPanel();DockPanel.SetDock(side,Dock.Top);frame.Children.Add(side);frame.Children.Add(body);Content=frame;
    SizeChanged+=delegate{Fit(ActualWidth);};
    Deactivated+=delegate{LeaveWindow();};
    StateChanged+=delegate{if(WindowState==WindowState.Minimized)LeaveWindow();};
    Closed+=delegate{StopWatch();ClearInbox();ClearWords();ClearCredentials();clock.Stop();SystemEvents.SessionSwitch-=Switch;SystemEvents.PowerModeChanged-=Power;StopCore();};
    SystemEvents.SessionSwitch+=Switch;SystemEvents.PowerModeChanged+=Power;
    PreviewKeyDown+=delegate(object sender,KeyEventArgs e){
        if(account!="" && e.Key==Key.L && Keyboard.Modifiers==ModifierKeys.Control){e.Handled=true; Lock();}
        else if(e.Key==Key.Escape && !busy){e.Handled=true;if(mask!=null)Conceal();else Back();}
    };
    clock.Tick+=delegate{Refresh();};clock.Start();Home();Refresh();
 }
 void Switch(object sender,SessionSwitchEventArgs e){
    if(e.Reason==SessionSwitchReason.SessionLock || e.Reason==SessionSwitchReason.RemoteDisconnect ||
        e.Reason==SessionSwitchReason.ConsoleDisconnect || e.Reason==SessionSwitchReason.SessionLogoff)
        Dispatcher.BeginInvoke(DispatcherPriority.Send,new Action(Lock));
 }
 void Power(object sender,PowerModeChangedEventArgs e){
    if(e.Mode==PowerModes.Suspend)Dispatcher.BeginInvoke(DispatcherPriority.Send,new Action(Lock));
 }
 void Refresh(){
    if(ExpireSession())return;
    if(expiryTick!=null)expiryTick();
    rail.IsEnabled=!busy;
    bar.Visibility=(busy || passiveLabel!="")?Visibility.Visible:Visibility.Collapsed;
    statusFrame.Visibility=status.Text==""?Visibility.Collapsed:Visibility.Visible;
    PrivateTick();
    string line=busy ? progress+" …  "+duration.Elapsed.TotalSeconds.ToString("0")+" s" : passiveLabel!=""?passiveLabel+"…":lastRoute;
    if(account!="" && IsActive && unread)line+=".  New activity";
    else if(liveInbox && account!="")line+=".  Watching for payments";
    if(account!="")line+=".  Locks in "+TimeSpan.FromSeconds(Math.Ceiling(Math.Max(0,300-session.Elapsed.TotalSeconds))).ToString(@"m\:ss");
    stamp.Text=line;
 }
 void StartPage(string title,string subtitle){
    redraw=null;syncLine=null;
    ClearWords();
    coverTransfer=null;
    view++;privacyEpoch++;expiryTick=null;revealBalance=null;mask=null;accountNotice=null;
    foreach(var field in privateFields)field.Text=Muted;
    privateFields.Clear();
    narrow=title!="";Margins();
    frame.Background=null;stamp.Foreground=ColorOf(Grey);
    page.VerticalAlignment=VerticalAlignment.Top;
    ClearCredentials();paymentApproval=null;addressCheck=null;
    passwords.Clear();
    page.Children.Clear();scroll.ScrollToHome();Notice("",false);
    if(title!=""){
        var head=Heavy(title,40,Ink);NameControl(head,"title");
        head.Margin=new Thickness(0,0,0,12);Add(head);
    }
    if(subtitle!="")Note(subtitle);
 }
 void Section(string text){
    var caption=Text(text,17,Navy,true);caption.Margin=new Thickness(0,9,0,10);Add(caption);
 }
 void Go(string id){tab=id;Rail();}
}
