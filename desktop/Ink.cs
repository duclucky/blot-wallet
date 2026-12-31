using System;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;

// Paper and ink. A private amount is always under the same blot, whatever its
// size, so the blot never hints at the value. Showing it draws the ink away.
sealed partial class Wallet {
    const string Mark="M31 5C41 3 45 12 52 15C62 19 61 30 57 36C53 42 58 51 49 55C41 59 36 51 28 54C19 58 9 54 9 45C9 38 3 34 5 25C7 16 16 18 20 12C23 8 26 6 31 5Z";
    const string Spill="M22 17C34 3 58 11 80 8C104 5 120 13 146 9C170 5 190 1 212 9C230 15 252 12 260 27C268 42 252 53 234 52C214 51 204 62 180 58C158 54 142 60 118 60C94 60 82 52 60 57C40 61 16 58 11 43C8 33 12 25 22 17Z M275 14A5 5 0 1 1 285 14A5 5 0 1 1 275 14Z M268 60A3.4 3.4 0 1 1 274.8 60A3.4 3.4 0 1 1 268 60Z M0 56A3 3 0 1 1 6 56A3 3 0 1 1 0 56Z";
    static bool still=false;
    static bool Motion {get{return !still && SystemParameters.ClientAreaAnimation && !SystemParameters.HighContrast;}}
    static Path Blot(double height,string color=Ink){
        return new Path{Data=Geometry.Parse(Spill),Fill=ColorOf(color),Stretch=Stretch.Uniform,Height=height,Width=height*4.15,
            HorizontalAlignment=HorizontalAlignment.Left,VerticalAlignment=VerticalAlignment.Center};
    }
    static UIElement Logo(double size,string ink=Ink,string gap=Hush){
        var art=new Canvas{Width=64,Height=64};
        art.Children.Add(new Path{Data=Geometry.Parse(Mark),Fill=ColorOf(ink)});
        foreach(var dot in new[]{new Rect(52,54,8,8),new Rect(4.5,3.5,9,9)}){
            var drop=new Ellipse{Width=dot.Width,Height=dot.Height,Fill=ColorOf(ink)};
            Canvas.SetLeft(drop,dot.X);Canvas.SetTop(drop,dot.Y);art.Children.Add(drop);
        }
        foreach(var slot in new[]{new Rect(19,26,7,9),new Rect(29.5,21,7,19),new Rect(40,26,7,9)}){
            var bar=new Rectangle{Width=slot.Width,Height=slot.Height,RadiusX=3.4,RadiusY=3.4,Fill=ColorOf(gap)};
            Canvas.SetLeft(bar,slot.X);Canvas.SetTop(bar,slot.Y);art.Children.Add(bar);
        }
        return new Viewbox{Child=art,Width=size,Height=size};
    }
    static UIElement Brand(){
        var row=Line();row.Children.Add(Logo(42));
        var word=Heavy("Blot",30);word.Margin=new Thickness(9,0,0,3);row.Children.Add(word);return row;
    }
    static Grid Hushed(TextBlock amount){
        var grid=new Grid{HorizontalAlignment=HorizontalAlignment.Left};
        var ink=Blot(amount.FontSize*1.12);ink.Fill=amount.Foreground;
        ink.RenderTransformOrigin=new Point(0,0.5);
        var pull=new ScaleTransform(1,1);ink.RenderTransform=pull;
        Action show=delegate{
            bool quiet=amount.Text==Muted;
            amount.Opacity=quiet?0:1;
            pull.BeginAnimation(ScaleTransform.ScaleXProperty,null);
            if(quiet || !Motion || !ink.IsVisible){ink.Visibility=quiet?Visibility.Visible:Visibility.Hidden;return;}
            var draw=new DoubleAnimation(1,0,TimeSpan.FromMilliseconds(320)){EasingFunction=new CubicEase{EasingMode=EasingMode.EaseInOut},FillBehavior=FillBehavior.Stop};
            draw.Completed+=delegate{if(amount.Text!=Muted)ink.Visibility=Visibility.Hidden;};
            pull.BeginAnimation(ScaleTransform.ScaleXProperty,draw);
        };
        System.ComponentModel.DependencyPropertyDescriptor.FromProperty(TextBlock.TextProperty,typeof(TextBlock))
            .AddValueChanged(amount,delegate{show();});
        grid.Children.Add(amount);grid.Children.Add(ink);show();
        return grid;
    }
    // Yellow from edge to edge, directly under the navigation.
    void Stage(UIElement content,double below=28){
        Add(new Border{Child=content,Background=ColorOf(Hush),Margin=new Thickness(-pad,-Rise,-pad,26),Padding=new Thickness(pad,20,pad,below)});
    }
    // One sheet of paper. Grey is what everyone sees, yellow what stays private.
    static Border Slip(string id,string title,bool open,out StackPanel body){
        body=new StackPanel();
        var head=Heavy(title,19);head.Margin=new Thickness(0,0,0,12);NameControl(head,id);body.Children.Add(head);
        return new Border{Child=body,Background=ColorOf(open?Loud:Hush),CornerRadius=new CornerRadius(6),Padding=new Thickness(18,16,18,18)};
    }
    static TextBlock SlipLine(Panel body,string key,string value,string id=""){
        var line=Label(value,15,Ink);if(value.StartsWith("0x",StringComparison.Ordinal))line.FontFamily=new FontFamily("Consolas");
        if(id!="")NameControl(line,id);
        SlipLine(body,key,line);return line;
    }
    static void SlipLine(Panel body,string key,UIElement value){
        var name=Label(key,14,Ink,false);name.TextWrapping=TextWrapping.NoWrap;
        var split=Between(name,value);split.Margin=new Thickness(0,0,0,9);body.Children.Add(split);
    }
    static Grid Side(UIElement left,UIElement right,double gap=14){
        var grid=new Grid();
        grid.ColumnDefinitions.Add(new ColumnDefinition());grid.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(gap)});grid.ColumnDefinitions.Add(new ColumnDefinition());
        Grid.SetColumn(right,2);grid.Children.Add(left);grid.Children.Add(right);return grid;
    }
    static WrapPanel Small(params Button[] buttons){
        var line=new WrapPanel();
        foreach(var b in buttons){b.MinHeight=36;b.Padding=new Thickness(14,5,14,6);b.Margin=new Thickness(0,0,8,8);line.Children.Add(b);}
        return line;
    }
    static CheckBox Tick(string id,string caption){
        var box=new CheckBox{Content=caption,Foreground=ColorOf(Ink),FontSize=15,Margin=new Thickness(0,5,0,11),Cursor=Cursors.Hand};
        NameControl(box,id);AutomationProperties.SetName(box,caption);
        var line=new FrameworkElementFactory(typeof(DockPanel),"Line");line.SetValue(Panel.BackgroundProperty,Brushes.Transparent);
        var square=new FrameworkElementFactory(typeof(Border),"Check");
        square.SetValue(FrameworkElement.WidthProperty,24.0);square.SetValue(FrameworkElement.HeightProperty,24.0);
        square.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Top);
        square.SetValue(Border.CornerRadiusProperty,new CornerRadius(4));
        square.SetValue(Border.BorderThicknessProperty,new Thickness(2));square.SetValue(Border.BorderBrushProperty,ColorOf(Ink));
        square.SetValue(Border.BackgroundProperty,ColorOf(Paper));
        var sign=new FrameworkElementFactory(typeof(TextBlock),"Sign");
        sign.SetValue(TextBlock.FontFamilyProperty,new FontFamily("Segoe MDL2 Assets"));sign.SetValue(TextBlock.FontSizeProperty,14.0);
        sign.SetValue(TextBlock.ForegroundProperty,ColorOf(Paper));
        sign.SetValue(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Center);sign.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Center);
        square.AppendChild(sign);line.AppendChild(square);
        var words=new FrameworkElementFactory(typeof(ContentPresenter));
        words.SetValue(FrameworkElement.MarginProperty,new Thickness(11,2,0,0));line.AppendChild(words);
        var template=new ControlTemplate(typeof(CheckBox)){VisualTree=line};
        var on=new Trigger{Property=CheckBox.IsCheckedProperty,Value=true};
        on.Setters.Add(new Setter(Border.BackgroundProperty,ColorOf(Ink),"Check"));on.Setters.Add(new Setter(TextBlock.TextProperty,"\uE73E","Sign"));
        template.Triggers.Add(on);
        var off=new Trigger{Property=UIElement.IsEnabledProperty,Value=false};off.Setters.Add(new Setter(UIElement.OpacityProperty,0.45,"Line"));
        template.Triggers.Add(off);box.Template=template;return box;
    }
    // Pages with these also show the full address for checking.
    static string Tiny(string address){return address.Length<20?address:address.Substring(0,6)+"…"+address.Substring(address.Length-6);}
    // The same payment twice: with the amount under ink, and without.
    Grid Pairing(string to,string feeTitle,string fee,out StackPanel inside,string block="",string from=""){
        StackPanel outside;
        var open=Slip("privacyPublic","Everyone sees",true,out outside);
        SlipLine(outside,"From",Tiny(from==""?account:from));
        SlipLine(outside,"To",Tiny(to));
        if(fee!="")SlipLine(outside,feeTitle,fee,"publicFee");
        if(block!="")SlipLine(outside,"Block",block);
        SlipLine(outside,"Amount",Blot(24));
        var closed=Slip("privacyPreview","Only you two see",false,out inside);
        return Side(open,closed);
    }
    // A full-width line in a list. Lists are lines on paper, not stacks of buttons.
    Button RowButton(string id,string name,UIElement content,Action action){
        var b=new Button{Content=content,Cursor=Cursors.Hand,Background=Brushes.Transparent,HorizontalContentAlignment=HorizontalAlignment.Stretch,Padding=new Thickness(12,11,12,11)};
        NameControl(b,id);AutomationProperties.SetName(b,name);
        var face=new FrameworkElementFactory(typeof(Border));
        face.SetValue(Border.BackgroundProperty,new TemplateBindingExtension(Control.BackgroundProperty));
        face.SetValue(Border.PaddingProperty,new TemplateBindingExtension(Control.PaddingProperty));
        face.SetValue(Border.CornerRadiusProperty,new CornerRadius(6));
        face.AppendChild(new FrameworkElementFactory(typeof(ContentPresenter)));
        b.Template=new ControlTemplate(typeof(Button)){VisualTree=face};
        b.MouseEnter+=delegate{b.Background=ColorOf(Hush);};b.MouseLeave+=delegate{b.Background=Brushes.Transparent;};
        b.Click+=delegate{try{action();}catch(Exception){Notice("This action could not be completed.",true);}};
        return b;
    }
    static Border Ruled(UIElement row){
        return new Border{Child=row,BorderBrush=ColorOf("#DAD6C8"),BorderThickness=new Thickness(0,0,0,1),Padding=new Thickness(0,2,0,2),Margin=new Thickness(-12,0,-12,0)};
    }
    static Grid Entry(string sign,string title,string detail,UIElement end){
        var row=new Grid();
        row.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});row.ColumnDefinitions.Add(new ColumnDefinition());row.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});
        var icon=Symbol(sign,18,Ink);icon.Margin=new Thickness(2,0,18,0);row.Children.Add(icon);
        var text=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
        var head=Label(title,16,Ink);head.TextTrimming=TextTrimming.CharacterEllipsis;head.TextWrapping=TextWrapping.NoWrap;text.Children.Add(head);
        if(detail!=""){var sub=Label(detail,14,Grey,false);sub.Margin=new Thickness(0,2,0,0);text.Children.Add(sub);}
        Grid.SetColumn(text,1);row.Children.Add(text);
        if(end!=null){Grid.SetColumn(end,2);row.Children.Add(end);}
        return row;
    }
    void Setting(Panel list,string id,string sign,string title,string detail,Action action){
        list.Children.Add(Ruled(RowButton(id,title,Entry(sign,title,detail,Symbol("\uE76C",13,Ink)),action)));
    }
}
