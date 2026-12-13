$ErrorActionPreference='Stop'
$path=(Resolve-Path 'reports/case_review.xlsx').Path
$excel=New-Object -ComObject Excel.Application
try {
    $excel.Visible=$false
    $excel.DisplayAlerts=$false
    $book=$excel.Workbooks.Open($path,0,$false)
    if ($book.ReadOnly) { throw 'Close the review workbook before refreshing.' }
    $source=$book.Worksheets.Item(6)
    if ($book.Worksheets.Count -eq 6) {
        $target=$book.Worksheets.Add([Type]::Missing,$source)
        $target.Name='Pivot'
        $target.Range('B2').Value2='Hourly trips by pickup zone'
        $target.Range('B2').Font.Size=14
        $target.Range('B3').Value2='Pivot'
        $cache=$book.PivotCaches().Create(1,"'$($source.Name)'!R5C2:R1013C6")
        $pt=$cache.CreatePivotTable($target.Range('B5'),'ZoneHour')
        $pt.PivotFields($source.Range('D5').Text).Orientation=1
        $pt.PivotFields($source.Range('C5').Text).Orientation=2
        $pt.PivotFields($source.Range('B5').Text).Orientation=3
        $null=$pt.AddDataField($pt.PivotFields($source.Range('E5').Text),'Valid',-4157)
        $null=$pt.AddDataField($pt.PivotFields($source.Range('F5').Text),'Delayed',-4157)
        $target.UsedRange.Font.Name='Helvetica Neue'
        $target.UsedRange.Font.Size=10
        $target.Range('B2').Font.Size=14
        $target.Columns.Item(1).ColumnWidth=2
        $target.Range('B:J').ColumnWidth=18
        $excel.ActiveWindow.DisplayGridlines=$false
        $book.Worksheets.Item(1).Activate()
    }
    $pivot=$book.Worksheets.Item('Pivot').PivotTables('ZoneHour')
    $null=$pivot.RefreshTable()
    Write-Output ($pivot.TableRange1.Rows.Count,$pivot.TableRange1.Columns.Count,$pivot.TableRange1.Rows.Item(28).Value2)
    if ($pivot.TableRange1.Cells.Item(28,8).Value2 -ne 283482 -or $pivot.TableRange1.Cells.Item(28,9).Value2 -ne 11312) {throw 'Pivot reconciliation failed'}
    $book.Save()
    $book.Close($false)
    $book=$excel.Workbooks.Open($path,0,$true)
    $book.Worksheets.Item('Pivot').PivotTables('ZoneHour').TableRange1.Cells.Item(28,9).Value2
    $book.Close($false)
} finally {
    $excel.Quit()
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
}


