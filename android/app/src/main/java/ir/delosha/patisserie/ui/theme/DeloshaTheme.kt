package ir.delosha.patisserie.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection

// DELOSHA Option 3 Palette: Cream, Caramel & Dark Chocolate
val DeloshaCream = Color(0xFFFAF3E8)
val DeloshaWarmWhite = Color(0xFFFFFDF9)
val DeloshaCaramel = Color(0xFFC8833D)
val DeloshaCaramelDark = Color(0xFFA96928)
val DeloshaChocolate = Color(0xFF42200E)
val DeloshaChocoMuted = Color(0xFF7A5741)
val DeloshaSoftGold = Color(0xFFD4A153)
val DeloshaBorder = Color(0xFFEADBC8)

private val DeloshaColorScheme = lightColorScheme(
    primary = DeloshaCaramel,
    onPrimary = DeloshaWarmWhite,
    secondary = DeloshaChocolate,
    onSecondary = DeloshaCream,
    tertiary = DeloshaSoftGold,
    background = DeloshaCream,
    onBackground = DeloshaChocolate,
    surface = DeloshaWarmWhite,
    onSurface = DeloshaChocolate,
    outline = DeloshaBorder
)

@Composable
fun DeloshaTheme(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        MaterialTheme(
            colorScheme = DeloshaColorScheme,
            content = content
        )
    }
}
