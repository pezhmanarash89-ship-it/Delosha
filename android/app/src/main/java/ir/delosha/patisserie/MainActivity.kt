package ir.delosha.patisserie

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import ir.delosha.patisserie.ui.DeloshaViewModel
import ir.delosha.patisserie.ui.theme.*

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            DeloshaTheme {
                DeloshaRootApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DeloshaRootApp(vm: DeloshaViewModel = viewModel()) {
    val state by vm.uiState.collectAsState()
    val navController = rememberNavController()
    var currentTab by remember { mutableStateOf("home") }
    val cartCount = state.cartQuantities.values.sum()

    Scaffold(
        containerColor = DeloshaCream,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "Delosha | دلوشا",
                            fontWeight = FontWeight.ExtraBold,
                            color = DeloshaChocolate
                        )
                        Text(
                            text = "دلوشا؛ هنر شیرین لحظه‌ها",
                            style = MaterialTheme.typography.labelSmall,
                            color = DeloshaCaramelDark
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = DeloshaCream)
            )
        },
        bottomBar = {
            NavigationBar(containerColor = DeloshaWarmWhite) {
                val navItems = listOf(
                    Triple("home", "خانه", Icons.Default.Home),
                    Triple("products", "محصولات", Icons.Default.GridView),
                    Triple("cart", "سبد خرید ($cartCount)", Icons.Default.ShoppingBag),
                    Triple("orders", "سفارش‌ها", Icons.Default.ReceiptLong),
                    Triple("profile", "حساب کاربری", Icons.Default.Person)
                )
                navItems.forEach { (route, label, icon) ->
                    NavigationBarItem(
                        selected = currentTab == route,
                        onClick = {
                            currentTab = route
                            navController.navigate(route) {
                                launchSingleTop = true
                            }
                        },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label, maxLines = 1) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = DeloshaCaramel,
                            selectedTextColor = DeloshaCaramel,
                            unselectedIconColor = DeloshaChocoMuted
                        )
                    )
                }
            }
        }
    ) { paddingValues ->
        NavHost(
            navController = navController,
            startDestination = "home",
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(DeloshaCream)
        ) {
            composable("home") {
                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    item {
                        Card(
                            shape = RoundedCornerShape(24.dp),
                            colors = CardDefaults.cardColors(containerColor = DeloshaChocolate)
                        ) {
                            Column(modifier = Modifier.padding(20.dp)) {
                                Text(
                                    text = "قنادی خانگی دلوشا · زنجان",
                                    color = DeloshaSoftGold,
                                    style = MaterialTheme.typography.labelMedium
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = "دلوشا؛ هنر شیرین لحظه‌ها",
                                    color = DeloshaCream,
                                    style = MaterialTheme.typography.headlineSmall,
                                    fontWeight = FontWeight.Bold
                                )
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    text = "سفارش آنلاین کیک، چیزکیک و دسرهای خانگی با تأیید مستقیم مدیر پیش از پرداخت.",
                                    color = DeloshaCream.copy(alpha = 0.85f),
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        }
                    }

                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(state.categories) { cat ->
                                FilterChip(
                                    selected = state.selectedCategoryId == cat.id,
                                    onClick = { vm.selectCategory(cat.id) },
                                    label = { Text(cat.nameFa) }
                                )
                            }
                        }
                    }

                    items(state.products) { product ->
                        Card(
                            shape = RoundedCornerShape(20.dp),
                            colors = CardDefaults.cardColors(containerColor = DeloshaWarmWhite)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(16.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = product.nameFa,
                                        fontWeight = FontWeight.Bold,
                                        color = DeloshaChocolate
                                    )
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = "${product.discountPriceToman ?: product.basePriceToman} تومان",
                                        color = DeloshaCaramelDark,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                Button(
                                    onClick = { vm.addToCart(product.id) },
                                    colors = ButtonDefaults.buttonColors(containerColor = DeloshaCaramel)
                                ) {
                                    Text("افزودن")
                                }
                            }
                        }
                    }
                }
            }
            composable("products") {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("کاتالوگ کامل محصولات دلوشا", color = DeloshaChocolate)
                }
            }
            composable("cart") {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("تعداد اقلام در سبد خرید: $cartCount", color = DeloshaChocolate)
                }
            }
            composable("orders") {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("پیگیری وضعیت تأیید و پرداخت سفارش‌ها", color = DeloshaChocolate)
                }
            }
            composable("profile") {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("حساب کاربری و پنل مدیریت فروشگاه دلوشا", color = DeloshaChocolate)
                }
            }
        }
    }
}
