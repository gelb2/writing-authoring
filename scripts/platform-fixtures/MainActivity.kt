package dev.writing.fixture
import android.os.Bundle
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.compose.ui.platform.ComposeView
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.ui.res.stringResource
import org.json.JSONObject

class MainActivity : ComponentActivity() {
 override fun onCreate(savedInstanceState: Bundle?) {
  super.onCreate(savedInstanceState)
  setContentView(R.layout.main)
  val expected=JSONObject(assets.open("expected.json").bufferedReader().readText())
  val results=JSONObject()
  for(key in expected.keys()) {
   val id=resources.getIdentifier(key,"string",packageName)
   check(id!=0)
   val actual=getString(id)
   check(actual==expected.getString(key)) { "resource mismatch: $key" }
   results.put(key,true)
  }
  check(findViewById<TextView>(R.id.label).text.toString()==expected.getString("empty"))
  check(getString(R.string.count,3).contains("3"))
  check(resources.getQuantityString(R.plurals.selected_files,2,2).contains("2"))
  val compose=ComposeView(this)
  compose.setContent { Column { Text(stringResource(R.string.error)); Text(stringResource(R.string.permission)); Text(stringResource(R.string.delete)); Text(stringResource(R.string.marketing)) } }
  findViewById<LinearLayout>(R.id.root).addView(compose)
  results.put("xmlView",true);results.put("formatted",true);results.put("plural",true)
  compose.post { filesDir.resolve("verification.json").writeText(results.toString()) }
 }
}
